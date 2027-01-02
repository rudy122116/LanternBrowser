"""Build a Lantern Private Web pack from explicitly chosen HTTPS publishers.

Python 3.11+, standard library only. Run web_index.py --help for options.
Search queries and browser profiles aren't inputs to this program.
"""
import argparse
from collections import deque
from html.parser import HTMLParser
import http.client
import ipaddress
import json
from pathlib import Path
import re
import socket
import ssl
import time
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

AGENT = "LanternIndexer"
MAX_BYTES = 8 * 1024 * 1024
KINDS = ("Web", "Photos", "Videos", "Shopping", "News", "Maps", "Books", "Code", "Science", "Culture")
CONTROL = re.compile(r"[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]")


def public_url(text, origin=None):
    if not text or len(text) > 2048 or CONTROL.search(text) or "\\" in text:
        return None
    try:
        parts = urlsplit(urljoin(origin or "", text))
        host = (parts.hostname or "").encode("idna").decode("ascii")
        if (parts.scheme != "https" or parts.port is not None or parts.username is not None
                or "." not in host or not re.fullmatch(r"[a-z0-9.-]+", host)
                or parts.query or (origin and host != urlsplit(origin).hostname)):
            return None
        if host.endswith((".local", ".internal", ".localhost", ".home.arpa")):
            return None
        path = parts.path or "/"
        if path.startswith("//") or re.search(r"\.(pdf|zip|png|jpe?g|gif|webp|svg|mp[34]|mov|exe|dmg|css|js)$", path, re.I):
            return None
        from urllib.parse import quote
        url = "https://" + host + quote(path, safe="/-._~%")
        return url if len(url) <= 2048 else None
    except (ValueError, UnicodeError):
        return None


def clean(text, n):
    # Keep within the shell's UTF-16 limits, even for non-BMP characters.
    value = " ".join(CONTROL.sub(" ", text).split())
    return value.encode("utf-16-le")[:2*n].decode("utf-16-le", errors="ignore")


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.links = []
        self.title = []
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        values = {k: v or "" for k, v in attrs}
        if tag == "title":
            self.in_title = True
        elif tag == "meta":
            key = (values.get("property") or values.get("name", "")).lower()
            self.meta[key] = self.meta.get(key, "") + " " + values.get("content", "")
        elif (tag == "a" and len(self.links) < 500 and "href" in values
              and not {"nofollow","sponsored","ugc"}.intersection(values.get("rel", "").lower().split())):
            self.links.append(values["href"])

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title.append(data)

    def entry(self, url, kind, robots):
        directives = " ".join([robots, self.meta.get("robots",""), self.meta.get(AGENT.lower(),"")]).lower()
        follow = not re.search(r"\b(nofollow|none)\b", directives)
        title = clean(self.meta.get("og:title") or "".join(self.title), 160)
        if not title or re.search(r"\b(noindex|none)\b", directives):
            return None, follow
        description = self.meta.get("description") or self.meta.get("og:description","")
        if re.search(r"\bnosnippet\b|max-snippet:\s*0", directives):
            description = ""
        if kind == "auto":
            key = self.meta.get("og:type","").lower().strip().split(".")[0]
            kind = {"product":"Shopping", "video":"Videos", "book":"Books",
                    "article":"News", "image":"Photos", "photo":"Photos"}.get(key,"Web")
        return [url,title,clean(description,240),kind], follow


def fetch(url):
    """Connect only to a validated public IP with the publisher's TLS name."""
    parts = urlsplit(url)
    host = parts.hostname
    addresses = socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
    for info in addresses:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved:
            raise ValueError("non-public host")
    context = ssl.create_default_context()
    conn = http.client.HTTPSConnection(host, timeout=10, context=context)
    try:
        with socket.create_connection((addresses[0][4][0],443),timeout=10) as raw:
            conn.sock = context.wrap_socket(raw, server_hostname=host)
            conn.request("GET",parts.path or "/",headers={
                "User-Agent": AGENT + "/1.0", "Accept-Encoding":"identity",
                "Accept":"text/html,text/plain,application/xhtml+xml"})
            response = conn.getresponse()
            data = response.read(1048577)
            if len(data)>1048576:
                raise ValueError("document over 1 MiB")
            return (response.status, response.headers.get_content_type(),
                    data.decode("utf-8", errors="replace"),
                    ",".join(response.headers.get_all("X-Robots-Tag", [])))
    finally:
        conn.close()


def crawl(seed, budget, kind="auto", get=fetch, pause=time.sleep):
    root = public_url(seed)
    if not root:
        raise ValueError("use a public HTTPS page without a query string")
    status, mime, body, _ = get(urljoin(root,"/robots.txt"))
    robots = RobotFileParser()
    if status == 404:
        robots.parse([])
    elif status == 200 and mime == "text/plain":
        robots.parse(body.splitlines())
    else:
        raise ValueError("robots policy unavailable")
    rate = robots.request_rate(AGENT)
    delay = max(2, robots.crawl_delay(AGENT) or 0, rate.seconds if rate else 0)
    queue, seen = deque([root]), {root}
    requests = 0
    while queue and requests < budget:
        url = queue.popleft()
        if not robots.can_fetch(AGENT,url):
            continue
        pause(delay)
        requests += 1
        status, mime, text, directives = get(url)
        if status in (401,403,429) or status >= 500:
            break
        if status != 200 or mime not in ("text/html","application/xhtml+xml"):
            continue
        page = Page()
        page.feed(text)
        page.close()
        entry, follow = page.entry(url, kind, directives)
        if entry:
            yield entry
        if follow:
            for href in page.links:
                if len(seen) >= budget * 5:
                    break
                dest = public_url(href,url)
                if dest and dest not in seen:
                    seen.add(dest)
                    queue.append(dest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sites",nargs="+",help="starting pages on publishers that permit indexing")
    parser.add_argument("--limit",type=int,default=25,help="page requests per site, maximum 1000")
    parser.add_argument("--kind",choices=("auto",*KINDS),default="auto")
    parser.add_argument("--output",type=Path,default=Path("lantern-index.json"))
    args = parser.parse_args()
    if not 1<=args.limit<=1000 or len(args.sites)>100:
        parser.error("Choose 1–1000 requests for each of up to 100 sites.")
    if args.output.exists():
        parser.error("Choose a new output file.")
    pages = {}
    size = 64
    for site in args.sites:
        try:
            for row in crawl(site,args.limit,args.kind):
                if row[0] in pages:
                    continue
                size += len(json.dumps(row,ensure_ascii=False).encode()) + 2
                if size>MAX_BYTES or len(pages)>=10000:
                    break
                pages[row[0]]=row
        except (ValueError,OSError,http.client.HTTPException) as exc:
            print("Skipped publisher:",exc)
        if size>MAX_BYTES or len(pages)>=10000:
            break
    if not pages:
        parser.error("No indexable pages returned. Try a direct public HTTPS page.")
    with args.output.open("x", encoding="utf-8") as file:
        json.dump({"format":"lantern-index-1","pages":list(pages.values())},file,ensure_ascii=False)
    print(f"Saved {len(pages)} entries to {args.output}")


if __name__=="__main__":
    main()
