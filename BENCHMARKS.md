# Lantern performance checks

## 3.9.2 · Player script

Run `node tests/player-bench.cjs ../old . . ../old` with the previous source tree in `../old` and CHROME_PATH set to Chromium. All network responses are local fixtures. Each batch parses twenty 483,914-character payloads and twenty sample player objects. The test checks that ad fields are removed and playable formats remain.

Six page runs per version, alternating in ABBA order, gave a median of 7.10 ms for 3.9.1 and 5.95 ms for 3.9.2. The individual page medians ranged from 6.7 to 8.4 ms and from 4.9 to 7.1 ms respectively. These ranges overlap. The test does not measure video startup, network delays, native WebView rendering or Speedometer.

## 3.9.1 · Download panel traffic

In an offline Chromium shell test, the Windows popup messages went from 11 messages (75,976 bytes) on 3.9.0 to 3 messages (226 bytes) on 3.9.1. The test opened Downloads over a simulated site and sent ten progress batches for fourteen downloads, waiting two animation frames between batches. Sizes count UTF-8 bytes for the JSON array of outgoing float messages only. The new Windows path sends panel bounds and corner radius when geometry changes. Earlier builds serialized the full panel on each update.

The general shell benchmark had mixed timings across two runs per version. Repeated actions improved, home menu timings rose, and switching tabs remained near 1 ms. These are isolated UI tests in a Linux environment. They do not measure native WebView rendering or Speedometer performance.

## 3.9.0 · Request matching


Five paired Linux runs over 500,000 lookups each, with eight repeating hostnames, a path-specific rule and 62,500 matching requests per pass. The test compares the uncached ruleset decision with the bounded host cache in the same process. The application crate used optimization level 3.

| Test | Times in milliseconds | Median |
| --- | --- | --- |
| Uncached | 68.30, 66.51, 61.90, 62.49, 74.87 | 66.51 |
| Cached | 24.21, 40.96, 25.30, 31.38, 39.45 | 31.38 |

Run locally with `cargo test --release --manifest-path src-tauri/Cargo.toml repeated_hosts -- --ignored --nocapture`. The test excludes WebView and network costs. It does not measure overall page speed. The hosted Speedometer 3.1 page returned ERR_EMPTY_RESPONSE in the build environment. No comparable Speedometer score was obtained.

# Lantern 3.6.0 performance report

Compared with Lantern 3.5.2 on the same Linux build host. The numbers cover the local interface, isolated Rust preparation work and a separate Chromium page benchmark. They do not measure installed Windows or macOS startup, whole-browser RAM or network page load times.

The source archive includes the shell samples, workload runs and Rust medians in `tests/results/3.6.0.json`. These are staged comparisons. Several changes shipped together, so some measurements combine their effects.

## Opening the Start Page

| Metric | 3.5.2 | 3.6.0 with deferred modules, before minification | 3.6.0 release assets | Release change |
| --- | ---: | ---: | ---: | ---: |
| Initial HTML, CSS and JS, bytes | 493,334 | 299,001 | 223,427 | -54.7% |
| Shell ready plus two animation frames, ms | 421.2 | 355.1 | 313.7 | -25.5% |
| Used JavaScript heap, bytes | 1,734,204 | 1,478,732 | 1,476,332 | -14.9% |
| Chromium embedder heap, bytes | 1,620,056 | 1,615,824 | 1,609,480 | -0.7% |

In the first pass, the shell median fell from 446.7 to 273.3 ms. In reverse order, it rose from 349.1 to 354.3 ms. The pooled result favors 3.6.0, but the timing improvement did not repeat in both passes. Payload and JavaScript heap reductions did repeat.

Each test used a new offline page at 1180 × 790, a mock Windows bridge, English UI, an empty profile and Chromium 158.0.8127.0 with GPU disabled. The clock starts just before injecting the shell and includes Playwright overhead. Memory comes from Chromium’s Runtime.getHeapUsage after a garbage collection request. The two heap figures cover different allocations and should be read separately.

The comparison used two passes in opposite order, discarding the first run in each group. Medians use 14 samples for each release and seven for the intermediate build. Observed shell times spanned 280.9–808.1 ms for 3.5.2 and 206.1–408.8 ms for 3.6.0. Scheduling and renderer creation vary on this shared host. The asset sizes are exact for the benchmark inputs. A native build also adds the platform bootstrap and CSP nonce. Extra languages, optional icons and the Safari layout have a separate first-use cost.

## Rust preparation

| Operation | Prior path | Updated path |
| --- | ---: | ---: |
| Parse strict bundled rules from text | 2.750 ms | 3.444 ms |
| Load the same rules with a valid binary cache | No cache | 0.635 ms |
| Read and parse 1,000 synthetic visits | 0.709 ms | 0.478 ms |
| Prepare state and rules on a cache miss | 2.654 ms | 4.122 ms |
| Prepare state and rules on a cache hit | 2.654 ms | 1.416 ms |

The updated raw parser was slower in this sample. The cache is what saves time on repeat launches. The synthetic preparation workload added 1.468 ms on a miss and saved 1.238 ms on a hit.

Each value is the median of 51 iterations. Strict mode includes adaway.txt, starter.txt and strict.txt. There are no remote lists. Reusing the index changed rule preparation by -76.9% versus 3.5.2 text parsing. The first launch or invalidation pays for generating and writing the cache. Warm reads also benefit from the OS file cache. The key hashes the input data on every load. Recompiling WebKit’s platform-specific rules is outside these measurements.

The profile fixture has 53,817 bytes. The old preparation case models the old read, compile and serialize sequence. The new case invokes the startup worker’s load function directly. This measures work, excluding thread launch, UI scheduling and WebView setup. Standalone optimized Rust harnesses used local dependency builds. Results can differ from a full release build. The profile read test compares whole-file input with a buffered reader. Both retain parsed JSON in memory.

## Activity with many tabs and visits

| Workload | 3.5.2 | 3.6.0 |
| --- | ---: | ---: |
| Characters sent by 20 saves after loading 400 visits | 571,360 | 87,500 |
| Characters for 100 URL notifications | 5,500 | 5,500 |
| Initial DOM rows from 1,000 history entries | 60 | 12 |
| Eligible aged tabs released out of seven | 0 | 7 |
| 100 tab switches in shell, ms | 2.5 | 2.5 |
| 100 alternating settings selections, ms | 17.4 | 8.4 |
| 100 menu open and close cycles, ms | 15.8 | 13.4 |
| Queue 50 background links, ms | 4.1 | 4.4 |

Tab switch time was unchanged in this sample. Queuing 50 background links took 0.3 ms longer. The test only queued links and issued no immediate native opens in either build.

Medians of five runs per version with order alternated. Timings cover synchronous JavaScript and mock IPC in Chromium. They exclude loading remote pages and creating or destroying native WebViews. The idle test ages ten synthetic tabs by 20 minutes with the live budget disabled. Pinned, playing and edited tabs are protected. The previous library capped the first page at 60 rows. The new library recycles rows as the user scrolls. A separate 1180 × 790 production test reached item 1,000 and then filtered to one result.

The large IPC saving (-84.7%) comes from omitting unchanged history. An ordinary save still carries preferences, bookmarks and other state. Download progress deltas carry a filename once. WebView2 or WebKit handles file bodies. No native download throughput or peak memory test was run.

## Assets and Windows package

| Artifact | Size in bytes |
| --- | ---: |
| Original Haven JPEG | 268,528 |
| Small inline preview | 5,630 |
| Medium WebP | 17,694 |
| Full WebP | 55,094 |
| Windows x64 setup 3.5.2 | 2,678,567 |
| Windows x64 setup 3.6.0 | 1,966,482 |

Installer sizes include compressed code, artwork and notices. Packaging and compiler settings changed together. Attribution to an individual compiler flag would require a separate build matrix.

## Speedometer 3.1

| Injected website scripts | Score as displayed |
| --- | ---: |
| 3.5.2 | 4.27 ± 0.80 |
| 3.6.0 release | 5.37 ± 0.59 |

One full run each at [BrowserBench](https://browserbench.org/Speedometer3.1/) in headless Chromium at 1280 × 900 with GPU disabled. The bridge was simulated, with Balanced privacy, native-mode page scripts and a sample cosmetic rule. No native network filter or browser chrome was running in this test. The runs used the build environment’s network proxy and overlapped other work. Treat them as smoke tests. They cannot establish a change in real browsing speed.

## Reproducing the tests

Run from the shared Lantern directory. Install Chrome or set CHROME_PATH to a Chromium executable. On Windows PowerShell use npm.cmd where appropriate. Replace the first path in each comparison with an extracted 3.5.2 Windows source directory.

```sh
npm ci
npm test
npm run test:ui
node tests/startup.cjs ../old/Lantern/Windows .
node tests/startup.cjs . ../old/Lantern/Windows
node tests/bench.cjs ../old/Lantern/Windows .
cargo run --release --locked --manifest-path src-tauri/Cargo.toml --example preparation
cargo test --release --locked --manifest-path src-tauri/Cargo.toml filter_cache::tests::timings -- --ignored --nocapture
node tests/speedometer.cjs ../old/Lantern/Windows
node tests/speedometer.cjs .
```

To isolate minification, set the LANTERN_BENCH_RAW environment variable to a fresh temporary directory when running npm run assets. Pass that directory to tests/startup.cjs as an additional input. The external Speedometer command needs access to BrowserBench. It uses standard TLS verification.

For native confirmation, compare both installed versions on the same device, WebView runtime, test profile and power plan. Record launch to first usable toolbar, private memory across the app and renderer processes, CPU during idle, tab restore latency and Speedometer in a real Lantern tab. Separate first launch after cache removal from repeat launches. Repeat in alternating order and keep the raw measurements. Avoid applying a percentage from these component tests to the complete browser.
