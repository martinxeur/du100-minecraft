#!/bin/bash
cd "$(dirname "$0")"
exec java -Xms2G -Xmx6G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 \
  -Dlog4j2.formatMsgNoLookups=true -Dfml.queryResult=confirm \
  -jar forge-1.12.2-14.23.5.2860.jar nogui
