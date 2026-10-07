"""Generate vector A4 colouring sheets and a five-page print pack from shared SVGs."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4,landscape
from svglib.svglib import svg2rlg
from reportlab.graphics import renderPDF
from pypdf import PdfReader
import shutil,subprocess
root=Path(__file__).resolve().parents[1]
types=['tropical','angel','puffer','dolphin','jellyfish']
width,height=landscape(A4)
pack=root/'output/pdf/little-ocean-colouring-pack.pdf'
c=canvas.Canvas(str(pack),pagesize=(width,height));c.setTitle('Little Ocean - five colouring sheets');c.setAuthor('Little Ocean')
def draw_sheet(pdf,type):
 drawing=svg2rlg(str(root/f'public/templates/{type}.svg'));scale=min((width-32)/drawing.width,(height-32)/drawing.height)
 pdf.saveState();pdf.translate((width-drawing.width*scale)/2,(height-drawing.height*scale)/2);pdf.scale(scale,scale);renderPDF.draw(drawing,pdf,0,0);pdf.restoreState()
for type in types:
 draw_sheet(c,type);c.showPage()
 single=root/f'tmp/pdfs/{type}.pdf';p=canvas.Canvas(str(single),pagesize=(width,height));draw_sheet(p,type);p.showPage();p.save()
 subprocess.run(['pdftoppm','-r','200','-singlefile','-png',str(single),str(root/f'public/templates/{type}')],check=True,stdout=subprocess.DEVNULL)
c.save();shutil.copy2(pack,root/'public/templates/little-ocean-colouring-pack.pdf')
reader=PdfReader(pack);assert len(reader.pages)==5
print('PRINT_PACK_OK:',len(reader.pages),'vector A4 landscape pages; five 200-DPI PNGs and five editable SVGs.')
