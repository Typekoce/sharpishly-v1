#!/bin/bash

sudo apt update
sudo apt install -y cifs-utils smbclient
smbclient -L //192.168.0.218 -U seaview

sudo mkdir -p /mnt/sharpishly
sudo chown maxie:maxie /mnt/sharpishly