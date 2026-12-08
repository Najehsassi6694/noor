O="/c/Users/djo/OneDrive/Bureau/NOOR-PUB"
rm -f "$O/NOOR-pub-16x9-4K-EN.mp4" "$O/NOOR-pub-9x16-EN.mp4"
node render.js 1080 1920 en "$O/NOOR-pub-9x16-EN.mp4" 30 1 &
node render.js 1080 1920 ar "$O/NOOR-pub-9x16-AR.mp4" 30 1
wait
node render.js 1920 1080 en "$O/NOOR-pub-16x9-4K-EN.mp4" 30 2
echo ALLDONE
