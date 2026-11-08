# Troubleshooting Memory

- **Flaky wall-clock tests (2026-11-08).** The dev container's CPU quota is 2 CPUs per 100 ms period (`/sys/fs/cgroup/cpu.max` = `200000 100000`), even though `nproc` reports 10. When the quota runs out, every process waits for the next period, adding about 50–100 ms. Any wall-clock assertion under ~500 ms is therefore flaky, especially while Stryker or parallel agents are running.
  - **Linearity checks:** use inputs large enough that a quadratic version would take well over 10 s, and a bound of about 1 s. Example: `test/core/text.test.ts` uses 200k inputs.
  - **Perf budgets:** assert the median or p99 after a warm-up, never a single sample. Run them with `describe.sequential`. Example: `test/perf/indexStore.test.ts`.
