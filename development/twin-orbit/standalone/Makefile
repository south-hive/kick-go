SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := test
.PHONY: doctor test web web-raw prove compare compare-data browser serve report
# Prefer the colocated compiler without changing the user's shell.
ifneq ($(wildcard ../.local/cargo/bin/rustup),)
export CARGO_HOME := $(abspath ../.local/cargo)
export RUSTUP_HOME := $(abspath ../.local/rustup)
export PATH := $(CARGO_HOME)/bin:$(PATH)
export RUSTUP_TOOLCHAIN := nightly-2026-08-15
endif

reports:
	mkdir -p reports

doctor: | reports
	@bash tools/doctor.sh 2>&1 | tee reports/doctor.log

test: | reports
	python3 tools/ruleset.py --check
	cargo test --locked --workspace 2>&1 | tee reports/test.log

web: | reports
	bash tools/web.sh 2>&1 | tee reports/web.log

web-raw: | reports
	bash tools/web.sh raw 2>&1 | tee reports/web-raw.log

prove: | reports
	python3 tools/proof.py 2>&1 | tee reports/verification.log

compare-data: | reports
	python3 tools/compare.py --prepare 2>&1 | tee reports/compare.log

compare: | reports
	python3 tools/compare.py 2>&1 | tee reports/compare.log

browser: | reports
	npm run test:browser 2>&1 | tee reports/browser.log

serve:
	@test -f dist/index.html || { echo 'Build dist first (make web)' >&2; exit 1; }
	node tools/server.mjs

report: | reports
	python3 tools/report.py

.PHONY: size-study record-four
size-study: | reports
	python3 tools/size-study.py

record-four: | reports
	cargo build --release --locked -p orbit-game
	echo 'seed,level,battle,tools,ticks,result,scoreA' > reports/matches-four.csv
	target/release/orbit-game record-four 1 100 >> reports/matches-four.csv
