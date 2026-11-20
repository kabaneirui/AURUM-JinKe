"""Regenerate the checked-in platform icons (Pillow)."""
from PIL import Image, ImageDraw
from pathlib import Path
root = Path(__file__).resolve().parents[1]
im=Image.new('RGBA',(1024,1024)); d=ImageDraw.Draw(im)
d.rounded_rectangle((45,45,979,979), radius=205, fill='#191c20', outline='#49453b', width=9)
for points in [[(423,282),(601,282),(665,450),(359,450)],[(267,505),(451,505),(518,686),(201,686)],[(571,505),(755,505),(823,686),(505,686)]]: d.polygon(points,fill='#f3cc82')
im.save(root/'assets/Aurum.icns',format='ICNS'); im.save(root/'assets/Aurum.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
