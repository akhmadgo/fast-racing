# Cuts the CC0 recordings listed in CREDITS.md into data/sound. sh tools/sound/clips.sh <folder with <id>/a.mp3>
# Loops are left open here; js/soundclips.js joins their ends after decoding, because mp3 adds a little silence on both sides.
F=$1; O=$(dirname "$0")/../../data/sound; mkdir -p "$O"
cut() { # name id start length channels kbps filters
  ffmpeg -v error -y -ss $3 -t $4 -i "$F/$2/a.mp3" -af "$7" -ac $5 -ar 44100 -c:a libmp3lame -b:a $6k -map_metadata -1 "$O/$1.mp3"; }
cut crash   675850 40.1 1.65 1 112 "afade=t=out:st=1.15:d=0.45,volume=0dB,alimiter=limit=0.9:level=1"
cut crash2  675850 38.08 1.1 1 112 "bandreject=f=4400:width_type=h:w=700,afade=t=out:st=0.6:d=0.45,alimiter=limit=0.9:level=1"
cut debris  703248 0 3.2 1 96 "highpass=f=140,afade=t=in:d=0.03,afade=t=out:st=2.2:d=1,volume=8dB,alimiter=limit=0.9:level=1"
cut gravel  251661 5 4.6 1 112 "highpass=f=70,volume=0dB"
cut scrape  385939 0.5 2.9 1 96 "highpass=f=160,volume=8dB"
cut wrench  349398 0.02 1.25 1 96 "afade=t=out:st=1:d=0.25"
cut crowd   649156 3 11 2 96 "highpass=f=110"
cut cheer   480725 2 7 2 96 "highpass=f=110,afade=t=in:d=0.25,afade=t=out:st=3.5:d=3.5,volume=15dB"
cut birds   387426 14 21 1 80 "highpass=f=1400,volume=6dB"
cut squeal  614627 25.15 5.8 1 96 "highpass=f=250,dynaudnorm=f=120:g=5:m=6:p=0.5"
cut squeal2 614627 49.65 4.1 1 96 "highpass=f=250,dynaudnorm=f=120:g=5:m=6:p=0.5"
