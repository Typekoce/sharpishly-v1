#!/bin/bash

clear

sudo chown -R seaview:www-data storage/email/
chmod -R 775 storage/email/

export PS1='\W \$ '

line='--------------'

echo $line"Start jobs"

cd app/php/src/cmd/

./job.sh

cd ../../../..

pwd

echo $line"start himalaya"

./start-himalaya.sh

echo $line"start worker email"

./background_worker.sh

echo $line"remember to start MCP"

# chmod +x start-mcp-client.sh
# ./start-mcp-client.sh

echo $line"remember to start indeed_alert_parser.py"
# todo call indeed_alert_parser.py

echo $line"remember to start audio_worker.sh on maxie@192.168.0.16"

