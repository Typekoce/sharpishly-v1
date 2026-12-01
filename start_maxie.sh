#!/bin/bash

# Kill the current one
kill 16055

# Start it again in the foreground so you can see errors
cd ~/Documents/sharpishly
~/piper-env/bin/python3 -u ./audio_worker.sh