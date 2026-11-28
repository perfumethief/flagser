from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.agl import UV2AGL
import unicodedata, math
ROOT=Path(__file__).parent
SRC=ROOT/'osifont-source.ttf'
COPYRIGHT='Copyright 2015-2023 Zefram Cochrane. Original osifont modified in 2026 as Veilradio ISO Optical.'
DISCLAIMER='Licensed under GNU General Public License version 3 only, with the Font Exception. If you create a document which uses this font, and embed this font or unaltered portions of this font into the document, this font does not by itself cause the resulting document to be covered by the GNU General Public License. This exception does not however invalidate any other reasons why the document might be covered by the GNU General Public License. See the accompanying license and build source.'
def names(family,ps,desc,copyright,license,license_url):
    return {'familyName':family,'styleName':'Regular','uniqueFontIdentifier':ps+'-1.0','fullName':family,'psName':ps,'version':'Version 1.000','description':desc,'copyright':copyright,'licenseDescription':license,'licenseInfoURL':license_url}
def write_font(file,family,ps,desc,cp,license,url,em,order,cmap,cs,metrics,asc,descender,cap,xh,mono):
    b=FontBuilder(em,isTTF=False)
    b.setupGlyphOrder(order);b.setupCharacterMap(cmap)
    b.setupCFF(ps,{'FullName':family,'FamilyName':family,'Weight':'Regular','version':'1.000','isFixedPitch':mono,'Notice':cp},cs,{})
    b.setupHorizontalMetrics(metrics)
    b.setupHorizontalHeader(ascent=asc,descent=descender,lineGap=round(em*.08))
    b.setupNameTable(names(family,ps,desc,cp,license,url))
    b.setupOS2(sTypoAscender=asc,sTypoDescender=descender,sTypoLineGap=round(em*.08),usWinAscent=asc,usWinDescent=-descender,sCapHeight=cap,sxHeight=xh,usWeightClass=400,usWidthClass=5,fsSelection=64,fsType=0)
    b.setupPost(isFixedPitch=mono);b.setupMaxp()
    b.save(file)
    test=TTFont(file)
    assert test.sfntVersion=='OTTO' and 'CFF ' in test and test.getBestCmap()==cmap
    print(file.name,len(cmap),file.stat().st_size,flush=True)
def optical():
    src=TTFont(SRC);gs=src.getGlyphSet();order=src.getGlyphOrder()
    em=src['head'].unitsPerEm
    sx=1.07/.73;sy=1
    spacing=round(3/88*em*sx);dx=spacing/2
    cs={};metrics={}
    for name in order:
        width=round(src['hmtx'][name][0]*sx+spacing) if src['hmtx'][name][0]>0 else 0
        rec=DecomposingRecordingPen(gs);gs[name].draw(rec)
        p=T2CharStringPen(width,None);rec.replay(TransformPen(p,(sx,0,0,sy,dx,0)))
        cs[name]=p.getCharString(optimize=False)
        bb=BoundsPen(None);rec.replay(TransformPen(bb,(sx,0,0,sy,dx,0)))
        metrics[name]=(width,round(bb.bounds[0]) if bb.bounds else 0)
    os=src['OS/2'];head=src['hhea']
    asc=max(head.ascent,src['head'].yMax);de=min(head.descent,src['head'].yMin)
    write_font(ROOT/'Veilradio-ISO-Optical.otf','Veilradio ISO Optical','Veilradio-ISO-Optical','Wide precision engineering lettering, expanded and tracked from osifont. Copyright and source provided.',COPYRIGHT,DISCLAIMER,'https://www.gnu.org/licenses/gpl-3.0.html',em,order,src.getBestCmap(),cs,metrics,asc,de,getattr(os,'sCapHeight',round(em*.7)),getattr(os,'sxHeight',round(em*.5)),False)
# Seven-row 5-column dot matrices. The original 05 sample characters are unchanged.
raw={
'A':'01110/10001/10001/11111/10001/10001/10001','B':'11110/10001/10001/11110/10001/10001/11110',
'C':'01111/10000/10000/10000/10000/10000/01111','D':'11110/10001/10001/10001/10001/10001/11110',
'E':'11111/10000/10000/11110/10000/10000/11111','F':'11111/10000/10000/11110/10000/10000/10000',
'G':'01110/10001/10000/10111/10001/10001/01110','H':'10001/10001/10001/11111/10001/10001/10001',
'I':'01110/00100/00100/00100/00100/00100/01110','J':'00111/00010/00010/00010/10010/10010/01100',
'K':'10001/10010/10100/11000/10100/10010/10001','L':'10000/10000/10000/10000/10000/10000/11111',
'M':'10001/11011/10101/10101/10001/10001/10001','N':'10001/11001/11001/10101/10011/10011/10001',
'O':'01110/10001/10001/10001/10001/10001/01110','P':'11110/10001/10001/11110/10000/10000/10000',
'Q':'01110/10001/10001/10001/10101/10010/01101','R':'11110/10001/10001/11110/10100/10010/10001',
'S':'01111/10000/10000/01110/00001/00001/11110','T':'11111/00100/00100/00100/00100/00100/00100',
'U':'10001/10001/10001/10001/10001/10001/01110','V':'10001/10001/10001/10001/10001/01010/00100',
'W':'10001/10001/10001/10101/10101/11011/10001','X':'10001/10001/01010/00100/01010/10001/10001',
'Y':'10001/10001/01010/00100/00100/00100/00100','Z':'11111/00001/00010/00100/01000/10000/11111',
'0':'01110/10001/10001/10001/10001/10001/01110','1':'00100/01100/00100/00100/00100/00100/01110',
'2':'01110/10001/00001/00010/00100/01000/11111','3':'11110/00001/00001/01110/00001/00001/11110',
'4':'00010/00110/01010/10010/11111/00010/00010','5':'11111/10000/10000/11110/00001/00001/11110',
'6':'01110/10000/10000/11110/10001/10001/01110','7':'11111/00001/00010/00100/01000/01000/01000',
'8':'01110/10001/10001/01110/10001/10001/01110','9':'01110/10001/10001/01111/00001/00001/01110',
'a':'00000/00000/01110/00001/01111/10001/01111','b':'10000/10000/10110/11001/10001/10001/11110',
'c':'00000/00000/01111/10000/10000/10000/01111','d':'00001/00001/01101/10011/10001/10001/01111',
'e':'00000/00000/01110/10001/11111/10000/01111','f':'00110/01001/01000/11100/01000/01000/01000',
'g':'00000/00000/01111/10001/10001/01111/00001/10001/01110','h':'10000/10000/10110/11001/10001/10001/10001',
'i':'00100/00000/01100/00100/00100/00100/01110','j':'00010/00000/00110/00010/00010/00010/00010/10010/01100',
'k':'10000/10000/10010/10100/11000/10100/10010','l':'01100/00100/00100/00100/00100/00100/01110',
'm':'00000/00000/11010/10101/10101/10101/10101','n':'00000/00000/10110/11001/10001/10001/10001',
'o':'00000/00000/01110/10001/10001/10001/01110','p':'00000/00000/11110/10001/10001/11110/10000/10000/10000',
'q':'00000/00000/01111/10001/10001/01111/00001/00001/00001','r':'00000/00000/10110/11001/10000/10000/10000',
's':'00000/00000/01111/10000/01110/00001/11110','t':'01000/01000/11100/01000/01000/01001/00110',
'u':'00000/00000/10001/10001/10001/10011/01101','v':'00000/00000/10001/10001/10001/01010/00100',
'w':'00000/00000/10001/10001/10101/10101/01010','x':'00000/00000/10001/01010/00100/01010/10001',
'y':'00000/00000/10001/10001/10001/01111/00001/10001/01110','z':'00000/00000/11111/00010/00100/01000/11111',
' ': '00000/00000/00000/00000/00000/00000/00000',
'.':'00000/00000/00000/00000/00000/00100/00100',',':'00000/00000/00000/00000/00000/00100/00100/01000',
':':'00000/00100/00100/00000/00100/00100/00000',';':'00000/00100/00100/00000/00100/00100/01000',
'!':'00100/00100/00100/00100/00100/00000/00100','?':'01110/10001/00001/00010/00100/00000/00100',
'[':'01110/01000/01000/01000/01000/01000/01110',']':'01110/00010/00010/00010/00010/00010/01110',
'(':'00010/00100/01000/01000/01000/00100/00010',')':'01000/00100/00010/00010/00010/00100/01000',
'{':'00011/00100/00100/01000/00100/00100/00011','}':'11000/00100/00100/00010/00100/00100/11000',
'/':'00001/00001/00010/00100/01000/10000/10000','\\':'10000/10000/01000/00100/00010/00001/00001',
'-':'00000/00000/00000/11111/00000/00000/00000','_':'00000/00000/00000/00000/00000/00000/11111',
'+':'00000/00100/00100/11111/00100/00100/00000','=':'00000/00000/11111/00000/11111/00000/00000',
'<':'00010/00100/01000/10000/01000/00100/00010','>':'01000/00100/00010/00001/00010/00100/01000',
'|':'00100/00100/00100/00100/00100/00100/00100','~':'00000/00000/01001/10110/00000/00000/00000',
'^':'00100/01010/10001/00000/00000/00000/00000','*':'00000/10101/01110/11111/01110/10101/00000',
'#':'01010/01010/11111/01010/11111/01010/01010','%':'11001/11010/00010/00100/01000/01011/10011',
'&':'01100/10010/10100/01000/10101/10010/01101','@':'01110/10001/10111/10101/10111/10000/01111',
'$':'00100/01111/10100/01110/00101/11110/00100','"':'01010/01010/01010/00000/00000/00000/00000',
"'":'00100/00100/01000/00000/00000/00000/00000','`':'01000/00100/00000/00000/00000/00000/00000',
'°':'01100/10010/10010/01100/00000/00000/00000','×':'00000/10001/01010/00100/01010/10001/00000',
'±':'00100/00100/11111/00100/00100/00000/11111','µ':'00000/00000/10001/10001/10001/11111/10000/10000',
'€':'00111/01000/11110/01000/11110/01000/00111','£':'00110/01001/01000/11100/01000/01000/11111',
'¥':'10001/01010/00100/11111/00100/11111/00100','·':'00000/00000/00000/00100/00000/00000/00000',
'→':'00000/00100/00010/11111/00010/00100/00000','←':'00000/00100/01000/11111/01000/00100/00000',
'↑':'00100/01110/10101/00100/00100/00100/00100','↓':'00100/00100/00100/00100/10101/01110/00100',
'∞':'00000/00000/01010/10101/01010/00000/00000','√':'00001/00001/00010/00010/10100/01100/01000',
'■':'00000/11111/11111/11111/11111/11111/00000','□':'00000/11111/10001/10001/10001/11111/00000',
'ß':'01110/10001/10010/10100/10010/10001/10110','æ':'00000/00000/01110/00101/01111/10100/01111',
'Æ':'01111/10100/10100/11110/10100/10100/10111','ø':'00000/00000/01111/10011/10101/11001/11110',
'Ø':'01111/10011/10011/10101/11001/11001/11110','œ':'00000/00000/01010/10101/10111/10100/01011',
'Œ':'01111/10100/10100/10110/10100/10100/01111','ð':'00100/01110/00010/01111/10001/10001/01110',
'Ð':'11110/10001/10001/11101/10001/10001/11110','þ':'10000/10000/11110/10001/10001/11110/10000/10000',
'Þ':'10000/11110/10001/10001/11110/10000/10000',
}
accent={'\u0300':[(-2,1),(-1,2)],'\u0301':[(-2,3),(-1,2)],'\u0302':[(-2,2),(-1,1),(-1,3)],'\u0303':[(-2,1),(-2,4),(-1,2),(-1,3)],'\u0308':[(-1,1),(-1,3)],'\u030a':[(-3,2),(-2,1),(-2,3),(-1,2)],'\u0327':[(7,2),(8,1)],'\u030c':[(-2,1),(-2,3),(-1,2)],'\u0304':[(-1,1),(-1,2),(-1,3)],'\u0306':[(-2,1),(-2,3),(-1,2)],'\u0307':[(-1,2)],'\u030b':[(-2,2),(-2,4),(-1,1),(-1,3)],'\u0328':[(7,3),(8,2)]}
def get_points(s):
    if s in raw:return {(row,col) for row,rs in enumerate(raw[s].split('/')) for col,ch in enumerate(rs) if ch=='1'}
    if s in ('\u00a0','\u2009','\u202f'):return set()
    if s in ('–','—','−'):return get_points('-')
    if s in ('‘','’'):return get_points("'")
    if s in ('“','”'):return get_points('"')
    if s=='…':return {(6,0),(6,2),(6,4)}
    parts=unicodedata.normalize('NFD',s)
    if len(parts)>1 and parts[0] in raw and all(a in accent for a in parts[1:]):
        pts=get_points(parts[0]);minrow=min((r for r,c in pts),default=0)
        for a in parts[1:]:
            pts|={(r+(max(minrow,0) if r<0 else 0),c) for r,c in accent[a]}
        return pts
    return None
def dot(p,cx,cy,r=37.5):
    # True CFF cubic circular dots; spacing and dot-radius match 05 exactly.
    k=r*.5522847498
    p.moveTo((cx+r,cy))
    p.curveTo((cx+r,cy+k),(cx+k,cy+r),(cx,cy+r));p.curveTo((cx-k,cy+r),(cx-r,cy+k),(cx-r,cy))
    p.curveTo((cx-r,cy-k),(cx-k,cy-r),(cx,cy-r));p.curveTo((cx+k,cy-r),(cx+r,cy-k),(cx+r,cy));p.closePath()
def phosphor():
    chars=sorted(set(raw)|set(' –—−‘’“”…  ')|{chr(c) for c in range(0xc0,0x180) if get_points(chr(c)) is not None},key=ord)
    cmap={ord(c):UV2AGL.get(ord(c),'uni%04X'%ord(c)) for c in chars}
    if len(set(cmap.values()))!=len(cmap):cmap={ord(c):'uni%04X'%ord(c) for c in chars}
    order=['.notdef']+[cmap[ord(c)] for c in chars]
    cs={};metrics={}
    for name,pts in [('.notdef',{(r,c) for r in range(7) for c in range(5) if r in (0,6) or c in (0,4)})]+[(cmap[ord(ch)],get_points(ch)) for ch in chars]:
        p=T2CharStringPen(600,None)
        for row,col in sorted(pts):dot(p,100+col*100,650-row*100)
        cs[name]=p.getCharString(optimize=False)
        metrics[name]=(600,round(62.5+min((col for row,col in pts),default=0)*100) if pts else 0)
    write_font(ROOT/'Veilradio-Phosphor-Matrix.otf','Veilradio Phosphor Matrix','Veilradio-Phosphor-Matrix','A seven-row 5-column optical dot display with vector circular dots.','Veilradio 2026. Original letterform grid.','SIL Open Font License 1.1.','https://openfontlicense.org/',1000,order,cmap,cs,metrics,1050,-280,688,488,True)
if __name__=='__main__':
 optical();phosphor()
