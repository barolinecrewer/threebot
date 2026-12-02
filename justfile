set shell := ["bash", "-cu"]

default:
    @just --list

setup:
    npm run setup

check:
    npm run check

dev:
    npm run dev

start:
    npm start

fixture scenario="activity":
    node scripts/fixture.mts --scenario '{{scenario}}'

fixture-dev scenario="activity":
    node scripts/local-pwa-dev.mts --scenario '{{scenario}}'
