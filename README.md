# Board JSON UI

UI skills make Board JSON. Faceboard and Whiteboard can draw the same Board JSON.

This project starts with a test for one skill: a list of appointments.

## Run the test

Use Node.js 24.24.0 on Linux x64. You need a CPU and at least 4 GB of free RAM.

```sh
npm ci --ignore-scripts
npm test
bash fetch-model.sh
npm run poc
```

The first run downloads a 1.12 GB model file. The next run uses the same file. We check the SHA-256 hash of the file each time.

## How it works

1. Read the rules in `SKILL.md`.
2. Read the sample data in `fixtures/appointments.json`.
3. Give the rules and data to a small local model.
4. The model makes Board JSON.
5. Check the raw output with Board JSON 1.0.0 and our tests. We do not fix the output.
6. Save the output and test time in `results/`.

We test zero, two, and three appointments. We run each case twice. We check the text, order, size, position, and number of items.

All sample data is fake. The input includes the number of appointments. The model still makes all parts of the Board JSON. We do not give the expected output to the model.

Use `BOARD_REPEATS=1 npm run poc` for one run per case. Use `BOARD_CASE=empty npm run poc` for a single case.

## Model

- Qwen2.5-1.5B-Instruct-GGUF (Q4_K_M, Apache-2.0)
- Model source: https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF
- Revision: `91cad51170dc346986eccefdc2dd33a9da36ead9`
- SHA-256: `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e`
- Runtime: node-llama-cpp 3.22.5
- Board JSON: 1.0.0

The model runs on the CPU. It uses no API key. We use temperature 0. A different CPU or runtime can give a different result.

## GitHub Actions

Actions runs the same test on a Linux CPU runner. The workflow caches the model file and checks its hash. The job has a 20-minute time limit. It saves the output and test time for seven days.

Standard GitHub runners are free for public repositories. Model downloads and GitHub caches still have limits.

This is a test only. It does not add a language model to Faceboard or Whiteboard.
