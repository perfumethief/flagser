from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import copy, math

here=Path(__file__).resolve().parent
root=here.parent
specs=[
    ("NimbusSans-Regular.otf","Veilradio Field Index","Regular","Veilradio-FieldIndex-Regular",1.0,.90,-.6/68,False),
    ("NimbusRoman-Italic.otf","Veilradio Vellum","Italic","Veilradio-Vellum-Italic",1.05,1.18,-.5/112,True),
    ("AquaCell-Regular.otf","Veilradio Lumen","Regular","Veilradio-Lumen-Regular",1.17,.79,1/112,False),
]
for src,family,style,ps,sx,sy,tracking,italic in specs:
    f=TTFont(here/src)
    gs=f.getGlyphSet()
    upm=f["head"].unitsPerEm
    order=f.getGlyphOrder()
    b=FontBuilder(upm,isTTF=False)
    b.setupGlyphOrder(order)
    b.setupCharacterMap(f.getBestCmap())
    chars={};metrics={}
    matrix=(sx,0,0,sy,0,0)
    for name in order:
        width,lsb=f["hmtx"][name]
        advance=max(0,round(width*sx+tracking*upm)) if width else 0
        pen=T2CharStringPen(advance,gs)
        gs[name].draw(TransformPen(pen,matrix))
        chars[name]=pen.getCharString(private=None,globalSubrs=None)
        bp=BoundsPen(gs);gs[name].draw(TransformPen(bp,matrix))
        metrics[name]=(advance,math.floor(bp.bounds[0]) if bp.bounds else 0)
    b.setupHorizontalMetrics(metrics)
    h=f["hhea"];o=f["OS/2"]
    b.setupHorizontalHeader(ascent=round(h.ascent*sy),descent=round(h.descent*sy),lineGap=round(h.lineGap*sy),caretSlopeRise=1000,caretSlopeRun=round(h.caretSlopeRun*sx/sy))
    full=family+(" Italic" if italic else "")
    license="SIL Open Font License 1.1" if "AquaCell" in src else "GNU Affero General Public License 3 with Font exception"
    licenseurl="https://openfontlicense.org/" if "AquaCell" in src else "https://www.gnu.org/licenses/agpl-3.0.html"
    copyright=f["name"].getDebugName(0)+"; Veilradio proportions modified 2026."
    b.setupNameTable({"familyName":family,"styleName":style,"uniqueFontIdentifier":ps+" 1.0","fullName":full,"psName":ps,"version":"Version 1.000","copyright":copyright,"licenseDescription":license,"licenseInfoURL":licenseurl})
    b.setupOS2(sTypoAscender=round(o.sTypoAscender*sy),sTypoDescender=round(o.sTypoDescender*sy),sTypoLineGap=round(o.sTypoLineGap*sy),usWinAscent=math.ceil(o.usWinAscent*sy),usWinDescent=math.ceil(o.usWinDescent*sy),usWeightClass=400,fsSelection=(1 if italic else 64),fsType=0,sxHeight=round(o.sxHeight*sy),sCapHeight=round(o.sCapHeight*sy),yStrikeoutPosition=round(o.yStrikeoutPosition*sy),yStrikeoutSize=round(o.yStrikeoutSize*sy))
    angle=math.degrees(math.atan(math.tan(math.radians(f["post"].italicAngle))*sx/sy))
    b.setupPost(italicAngle=angle,underlinePosition=round(f["post"].underlinePosition*sy),underlineThickness=max(1,round(f["post"].underlineThickness*sy)))
    b.setupCFF(ps,{"FullName":full,"FamilyName":family,"Weight":"Regular","version":"1.0","Notice":copyright+" "+license,"ItalicAngle":angle},chars,{})
    if italic: b.font["head"].macStyle |= 2
    # Keep the original Latin ligatures and kerning rules. Scale positional values
    # and mark anchors along with the glyph outlines.
    for tag in ["GSUB","GPOS"]:
        if tag not in f:continue
        t=copy.deepcopy(f[tag]);seen=set()
        def scale(obj):
            if id(obj) in seen:return
            seen.add(id(obj))
            if isinstance(obj,(tuple,list)):
                for item in obj:scale(item)
            elif isinstance(obj,dict):
                for item in obj.values():scale(item)
            elif hasattr(obj,"__dict__"):
                for k,v in vars(obj).items():
                    if k in ["XAdvance","XPlacement","XCoordinate"] and isinstance(v,int):setattr(obj,k,round(v*sx))
                    elif k in ["YAdvance","YPlacement","YCoordinate"] and isinstance(v,int):setattr(obj,k,round(v*sy))
                    else:scale(v)
        if tag=="GPOS":scale(t)
        b.font[tag]=t
    b.save(root/(ps+".otf"))
    out=TTFont(root/(ps+".otf"))
    assert out.getBestCmap()==f.getBestCmap()
    for glyph in out.getGlyphSet().values():
        glyph.draw(BoundsPen(out.getGlyphSet()))
    print(ps,len(order),len(out.getBestCmap()))
