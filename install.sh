#!/bin/bash

python3 -m venv ~/piper-env
source ~/piper-env/bin/activate
pip install piper-tts beautifulsoup4 pypdf
python3 -m piper.download_voices en_GB-alan-medium --data-dir ~/piper-voices


source ~/piper-env/bin/activate
pip install --upgrade pip
pip install piper-tts beautifulsoup4 pypdf requests