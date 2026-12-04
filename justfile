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

# --- QA: test a branch in a throwaway checkout on fixture data (never touches the live install) ---
qa_dir := env("THREEBOT_QA_DIR", home_directory() / "threebot-qa")

# Check out a branch into the QA worktree and build it (default: the animated-avatar PR)
qa-setup branch="petdex-upstream-final":
    git fetch origin '{{branch}}'
    if [ -d '{{qa_dir}}' ]; then git -C '{{qa_dir}}' checkout --detach FETCH_HEAD 2>/dev/null || git -C '{{qa_dir}}' checkout --detach "origin/{{branch}}"; else git worktree add --detach '{{qa_dir}}' "origin/{{branch}}"; fi
    git -C '{{qa_dir}}' log --oneline -1
    cd '{{qa_dir}}' && npm run setup

# Run the QA build with hot reload on fixture data, then open the printed URL
qa scenario="avatars":
    cd '{{qa_dir}}' && node scripts/local-pwa-dev.mts --scenario '{{scenario}}'

# Run the full gate on the QA checkout
qa-check:
    cd '{{qa_dir}}' && npm run check

# Make test uploads for avatar QA in <qa_dir>/qa-assets
qa-assets:
    mkdir -p '{{qa_dir}}/qa-assets'
    cd '{{qa_dir}}/qa-assets' && \
    ffmpeg -loglevel error -y -f lavfi -i testsrc=size=480x270:rate=10 -t 2 nonsquare.gif && \
    ffmpeg -loglevel error -y -f lavfi -i testsrc=size=512x512:rate=10 -t 2 -c:v libwebp_anim -loop 0 animated.webp && \
    ffmpeg -loglevel error -y -f lavfi -i testsrc=size=64x64:rate=30 -frames:v 301 -loop 0 too-many-frames.gif && \
    ffmpeg -loglevel error -y -f lavfi -i testsrc=size=3000x3000:rate=1 -frames:v 5 -c:v libwebp_anim -loop 0 too-many-pixels.webp && \
    ffmpeg -loglevel error -y -f lavfi -i "nullsrc=size=360x360:rate=30,geq=random(1)*255:128:128" -frames:v 300 -c:v libwebp_anim -lossless 1 -loop 0 slow-noisy.webp && \
    ffmpeg -loglevel error -y -f lavfi -i testsrc=size=800x600 -frames:v 1 static.png
    @echo "Upload each from {{qa_dir}}/qa-assets:"
    @echo "  nonsquare.gif         -> animated, cropped square"
    @echo "  animated.webp         -> animated"
    @echo "  too-many-frames.gif   -> static still (over 300 frames)"
    @echo "  too-many-pixels.webp  -> static still (over the pixel limit)"
    @echo "  slow-noisy.webp       -> static still (encode too slow or over 5 MB)"
    @echo "  static.png            -> static, cropped square"
    @echo "Then check: avatars under 18px, the favicon and reduced motion show the still."

# Remove the QA worktree
qa-clean:
    git worktree remove --force '{{qa_dir}}'
