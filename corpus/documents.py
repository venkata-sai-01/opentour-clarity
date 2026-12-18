"""Local, bounded document extraction and transparent word coverage."""
from io import BytesIO
from pathlib import Path
from html import escape
import re
import subprocess
import unicodedata
import zipfile


def extract(name, raw, ocr=False):
    if not 0 < len(raw) <= 25_000_000:
        raise ValueError("Use a file of 1–25,000,000 bytes")
    ext = Path(name).suffix.lower()
    chunks, skipped, scans = [], [], 0
    if ext == '.pdf':
        import pymupdf
        with pymupdf.open(stream=raw, filetype='pdf') as doc:
            if doc.needs_pass or len(doc)>300:
                raise ValueError("Use an unlocked PDF of up to 300 pages")
            for i, page in enumerate(doc, 1):
                value = page.get_text(sort=True)
                if not value.strip() and ocr and scans < 15:
                    factor = min(3,2400/max(1,page.rect.width,page.rect.height))
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(factor,factor),colorspace=pymupdf.csGRAY)
                    value = subprocess.run(['tesseract','stdin','stdout','-l','eng'],
                        input=pix.tobytes('png'),capture_output=True,check=True,timeout=25).stdout.decode()
                    scans += 1
                if not value.strip():
                    skipped.append(i)
                chunks.append(value)
                if sum(map(len,chunks))>1_000_000:
                    raise ValueError("Split the document")
    elif ext == '.docx':
        import docx
        with zipfile.ZipFile(BytesIO(raw)) as z:
            if len(z.infolist())>4000 or sum(x.file_size for x in z.infolist())>70_000_000:
                raise ValueError("Oversize Word archive")
        for elem in docx.Document(BytesIO(raw)).iter_inner_content():
            if hasattr(elem,'rows'):
                chunks.extend(' '.join(c.text for c in r.cells) for r in elem.rows)
            else:
                chunks.append(elem.text)
    elif ext in ('.txt','.md'):
        chunks.append(raw.decode('utf-8-sig'))
    else:
        raise ValueError("Choose PDF, DOCX, TXT or Markdown")
    text = '\n'.join(chunks)
    if len(text)>1_000_000:
        raise ValueError("Split the document")
    return dict(text=text,unread_pages=skipped,ocr_pages=scans)


def words(text):
    return re.findall(r'\w+',unicodedata.normalize('NFKC',text).casefold())


def compare(text, references, n=4):
    draft = words(text)
    if len(draft)<n or not references:
        raise ValueError("No eligible text or no comparison sources")
    index = {}
    for i in range(len(draft)-n+1):
        index.setdefault(tuple(draft[i:i+n]),[]).append(i)
    covered, rows = set(), []
    for name, source in references:
        terms=words(source)
        present={tuple(terms[i:i+n]) for i in range(len(terms)-n+1)}
        hits={j for gram in present for i in index.get(gram,()) for j in range(i,i+n)}
        covered.update(hits)
        rows.append((name,len(hits)))
    return dict(total=len(draft),matched=len(covered),score=100*len(covered)/len(draft),sources=rows,n=n)


def render(result, fmt):
    lines=['OpenTour Clarity / Exact similarity',
           f"{result['matched']} of {result['total']} words matched ({result['score']:.1f}%)",
           f"Minimum phrase length {result['n']} words",
           'Source counts can overlap. Review citations before drawing conclusions.']
    lines.extend(f'{count} words - {title}' for title,count in result['sources'])
    if fmt=='html':
        return '<!DOCTYPE html><meta charset="utf-8"><title>Similarity</title>'+''.join(
            '<p>'+escape(s)+'</p>' for s in lines)
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    stream=BytesIO()
    pdfmetrics.registerFont(TTFont('DejaVu','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
    style=getSampleStyleSheet()['BodyText']
    style.fontName='DejaVu'
    story=[]
    for s in lines:
        story.extend([Paragraph(escape(s),style),Spacer(1,6)])
    SimpleDocTemplate(stream).build(story)
    return stream.getvalue()
