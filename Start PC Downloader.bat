@echo off
title Musiz Musi PC Downloader
cd /d "%~dp0"
python -m pip install -q -U yt-dlp >nul 2>&1
python helper\musiz_helper.py
pause
