# Funder Report Agent

A Forge app and Rovo agent for the Atlassian Codegeist 2026 hackathon.

Every number in a charity's report to its funders stands for a person. This app counts those numbers from Jira with plain code, shows exactly which records are missing, and waits for a person to approve before anything is sent.

## What it does

* Funder rules are written as a table on a Confluence page: Metric, JQL, Method (count, distinct count, or sum hours), Field, Date field.
* Code counts every number from Jira. No AI makes or changes a number.
* Every number has a status (COMPLETE, WARNINGS or INCOMPLETE), the exact JQL, how many issues were read, and the names of missing records.
* Errors are clear. A wrong page title, a bad date, or a page with no table gives an error, not a guess. INCOMPLETE gives no number.
* A person must approve. The approved numbers are saved with the approver's name and the time, and the app gives text ready to paste into a funder email.
* The page compares the numbers with the last approved report and shows the change.
* The Rovo agent has three actions: calculate the numbers, check readiness (names the records to fix), and compare with the last approved report. The agent never counts by itself. It only reports what the action returned.

## How it is built

* `manifest.yml`: a `jira:projectPage` module (UI Kit) and a `rovo:agent` module with three actions. Runtime nodejs24.x. Scopes: read:jira-work, read:confluence-content.all, read:page:confluence, read:jira-user, storage:app.
* `src/lib/`: the counting engine. Plain JavaScript with no Forge imports (rules parser, paging, metrics, report, approval, readiness and compare).
* `src/index.js`: the three Rovo action functions.
* `src/resolver.js` and `src/frontend/`: the Jira page.
* `test/`: 57 automated tests.
* Approved reports are saved in Forge storage (KVS). Everything runs inside Atlassian, with no outside servers.

## Run the tests

You need Node 20 or newer.

    npm install
    npm test

## Try the app

The install link and step by step instructions for judges are on the Devpost project page. The app also has built in sample data: use the rules page title "Demo: Funder A rules".

## Honest notes

* I have not tested this with charity staff yet.
* The sample data is made up. It uses the same engine and the same checks as real data.
* `scripts/seed.js` creates fake demo cases in a Jira site. It needs your own site URL, email and API token, which stay on your computer.

Built alone by Anna, a Master of IT student in Sydney.
