// The same controller runs in the shell and the isolated WebKit panel.
// Keep button order stable so native click indices always identify the same tab.
function bindTabSearch(find) {
  const list = find.parentElement.querySelector("#results");
  const rows = Array.from(list.querySelectorAll("button[data-tab]"));
  const empty = list.querySelector("p");
  let matches = rows,
    index = -1;
  function highlight(next) {
    matches[index]?.classList.remove("focusedTab");
    index = next;
    const row = matches[index];
    if (row) {
      row.classList.add("focusedTab");
      row.scrollIntoView({ block: "nearest" });
    }
  }
  find.oninput = () => {
    highlight(-1);
    const q = find.value.toLowerCase().trim();
    matches = rows.filter((row) => {
      const hit = row.dataset.match.includes(q);
      if (row.hidden === hit) row.hidden = !hit;
      return hit;
    });
    empty.hidden = matches.length > 0;
    list.scrollTop = 0;
  };
  find.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229 || !matches.length) return;
    if (e.key === "Enter") {
      e.preventDefault();
      matches[Math.max(index, 0)].click();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = matches.length;
      highlight(
        e.key === "ArrowDown"
          ? (index + 1) % n
          : index <= 0
            ? n - 1
            : index - 1,
      );
    }
  };
  find.focus();
}
