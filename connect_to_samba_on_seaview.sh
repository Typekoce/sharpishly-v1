#!/bin/bash

sudo apt update
sudo apt install -y cifs-utils smbclient
smbclient -L //192.168.0.218 -U seaview

sudo mkdir -p /mnt/sharpishly
sudo chown maxie:maxie /mnt/sharpishly

sudo mount -t cifs //192.168.0.218/SHARPISHLY /mnt/sharpishly \
  -o credentials=/home/maxie/.smb/seaview,uid=maxie,gid=maxie,iocharset=utf8