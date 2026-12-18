"""Synthetic offline fixtures for the Interpreter integration suite."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image, ImageFont, ImageDraw
from pypdf import PdfReader, PdfWriter
from zipfile import ZipFile,ZIP_DEFLATED
from xml.sax.saxutils import escape
import io,os,sys,json,hashlib
here=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[3]/"desktop"/".build"/"interpreter-qa"/"interpreter"
here.mkdir(parents=True,exist_ok=True)
fonts=Path(os.environ.get("SYSTEMROOT","C:/Windows"))/"Fonts"
pdfmetrics.registerFont(TTFont("Sans",str(fonts/"malgun.ttf")))
pdfmetrics.registerFont(TTFont("Japanese",str(fonts/"NotoSansJP-VF.ttf")))
c=canvas.Canvas(str(here/"review.pdf"),pagesize=A4,pageCompression=1)
lines=["Study groups improve reading comprehension.", "A simple study plan makes practice easier.", "The small bird reads a book.", "The student carefully read the article in the library.", "This sentence must never leave the device.", "이 문장은 외부로 전송되면 안 됩니다.", "학생은 어제 도서관에서 책을 읽었다.", "私は図書館で本を読んだ。"]
for n in range(1,6):
 c.setFont("Helvetica-Bold",24); c.setFillColorRGB(.12,.19,.34);c.drawString(64,755,f"Learning in context    /   {n:02}")
 c.setFillColorRGB(.28,.32,.43);c.setFont("Sans",14)
 c.bookmarkPage("s%d"%n);c.addOutlineEntry("Section %d"%n,"s%d"%n,level=0,closed=False)
 for idx,line in enumerate(lines):
  c.setFont("Japanese" if "図書館" in line else "Sans",14)
  c.drawString(64,683-idx*33,line)
 c.setFont("Sans",14)
 c.drawString(64,405,"Source %d: "%n+["-","Physics explains how forces change the motion of an object.","Plants use sunlight to create sugar through photosynthesis.","The moon orbits Earth about once every 27 days.","A merge test links two independent sources.","An index connects a term to its location."][n])
 image=Image.new("RGB",(1500,790),(227,233,244))
 d=ImageDraw.Draw(image)
 for i in range(90):
  d.rounded_rectangle((150+i*14,50+(i*97)%500,160+i*14,700),4,fill=(94,101+int(i*.9),214))
 c.drawImage(ImageReader(image),65,120,width=446,height=234)
 c.drawString(64,69,f"Calix Interpreter     |     Reader lab {n}")
 c.showPage()
c.save()
c=canvas.Canvas(str(here/"scan.pdf"),pagesize=A4,pageCompression=1)
samples=[("NotoSansKR-VF.ttf","오늘은 도서관에서 책을 읽었습니다."),("NotoSansJP-VF.ttf","今日は図書館で本を読みました。"),("arial.ttf","The quick brown fox jumps over a lazy dog."),("NotoSansJP-VF.ttf","本を読む時間です。")]
for i,(font,phrase) in enumerate(samples):
 im=Image.new("RGB",(1654,2339),"white")
 d=ImageDraw.Draw(im)
 f=ImageFont.truetype(str(font),64)
 if i==3:
  for j,ch in enumerate(phrase):d.text((1160,100+j*90),ch,font=f,fill="#101010")
 else:
  d.text((110,445),phrase,font=f,fill="#121212")
  d.text((110,600),"CALIX 2026",font=ImageFont.truetype(str(fonts/"arial.ttf"),58),fill="black")
 c.drawImage(ImageReader(im),0,0,width=A4[0],height=A4[1])
 if i!=3:
  c.setFont("Helvetica",21);c.drawString(40,735,"Existing %d"%(i+1))
 c.showPage()
c.save()
c=canvas.Canvas(str(here/"raster.pdf"),pagesize=A4)
c.drawImage(ImageReader(im),0,0,width=A4[0],height=A4[1])
c.showPage();c.save()
writer=PdfWriter()
for page in PdfReader(here/"review.pdf").pages:writer.add_page(page)
writer.encrypt("sample-123")
writer.write(here/"protected.pdf")
(here/"damaged.pdf").write_bytes(b"%PDF-1.4\ninvalid xref %%EOF")
book=["Chapter 1  Learning"]+[f"Chapter paragraph {i}: "+lines[i%len(lines)]+" "+("Reading develops vocabulary and a habit of independent study. "*4) for i in range(2,21)]
(here/"memo.txt").write_text('\n\n'.join(book),encoding="utf8")
with ZipFile(here/"book.docx","w",compression=ZIP_DEFLATED) as z:
 z.writestr("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
 z.writestr("_rels/.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
 z.writestr("word/document.xml",'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+''.join('<w:p><w:r><w:t>'+escape(v)+'</w:t></w:r></w:p>' for v in book)+'</w:body></w:document>')
with ZipFile(here/"novel.epub","w") as z:
 z.writestr("mimetype","application/epub+zip")
 z.writestr("META-INF/container.xml",'<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/story.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr("OPS/story.opf",'<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata/><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>')
 for idx,part in enumerate((book[:9],book[9:])):
  z.writestr("OPS/ch%d.xhtml"%(idx+1),'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Section %d</title></head><body><script>window.pwn=true</script><img src="https://example.invalid/a"/> '%(idx+1)+''.join('<p>'+escape(v)+'</p>' for v in part)+'</body></html>')

bulk=here.parent/"tauri-pdf"
bulk.mkdir(exist_ok=True,parents=True)
c=canvas.Canvas(str(bulk/"reflow.pdf"),pagesize=A4,pageCompression=0)
for n in range(1,501):
 c.setPageSize(A4[::-1] if 140<=n<310 else A4)
 c.setFont("Sans",14);height=c._pagesize[1]
 c.drawString(70,height-61,"Calix Lab Section "+str(n))
 c.drawString(70,height-113,"학습 기록" if n<500 else "최종 분석 결과")
 if n in (10,454,499):c.drawString(70,height-141,"공동연구자")
 c.setFillColorRGB(.18,.23,.35)
 c.setFont("Helvetica",8)
 for row in range(22):
  c.drawString(70,height-180-row*16,"Reading log "+str(n)+" / "+str(row+1)+"   "+("Study materials and weekly notes. "*3))
 c.showPage()
c.save()
print("Interpreter fixtures ready")
