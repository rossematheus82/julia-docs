/**
 * Preenche o template novo de DPI-FP replicando o caminho real da app
 * (collectCheckedWidgets -> flatten -> paintCheckedMarks), para conferencia visual.
 */
import { PDFDocument, PDFName, rgb } from 'pdf-lib'
import { readFileSync, writeFileSync } from 'fs'

const TPL = 'templates-ses/dpi-fp/DPI-FP-form-especifico-2026-09-14.pdf'

const text = {
  Text1: 'MARIA APARECIDA DOS SANTOS SILVA', Text4: '67', Text57: 'Mara Santos',
  Text41: 'OUTRAS-CAUSAS-2.2', Text42: 'mMRC-3', Text43: 'QTD-PERIODO-2.3',
  Text51: '27', Text54: '12', Text55: '2026',
  Text58: '[2.1 CARACTERISTICAS CLINICAS]',
  Text59: '[OUTROS SINTOMAS RELEVANTES]',
  Text60: '[5 JUSTIFICATIVA DA TROCA]',
}
const checks = [
  'Button14','Button15','Button16','Button17','Button18','Button19',
  'Button20','Button21','Button22','Button23','Button24','Button25',
  'Button26','Button27',
  'Button32','Button36','Button37','Button38','Button39','Button40',
]

// Mesma logica de collectCheckedWidgets() em src/lib/pdf/fill-specific.ts
function collectCheckedWidgets(doc) {
  const marks = []
  const pages = doc.getPages()
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const arr = pages[pageIndex].node.Annots?.()?.asArray?.() ?? []
    for (const ref of arr) {
      try {
        const w = doc.context.lookup(ref)
        if (!w?.dict) continue
        if (w.dict.get(PDFName.of('Subtype'))?.toString() !== '/Widget') continue
        const as = w.dict.get(PDFName.of('AS'))
        if (!as) continue
        const asStr = as.toString()
        if (asStr === '/Off' || asStr === '') continue
        const n = w.dict.get(PDFName.of('AP'))?.dict?.get(PDFName.of('N'))
        if (!n?.dict) continue
        if (![...n.dict.keys()].map(k => k.toString()).includes(asStr)) continue
        const r = w.dict.get(PDFName.of('Rect'))
        if (!r?.array || r.array.length < 4) continue
        const [x1, y1, x2, y2] = r.array.map(v => v.numberValue)
        marks.push({ pageIndex, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, r: Math.min(x2 - x1, y2 - y1) * 0.3 })
      } catch {}
    }
  }
  return marks
}

const doc = await PDFDocument.load(readFileSync(TPL))
const form = doc.getForm()
for (const [k, v] of Object.entries(text)) {
  const f = form.getTextField(k); f.setFontSize(10); f.setText(v)
}
for (const k of checks) form.getCheckBox(k).check()

const marks = collectCheckedWidgets(doc)
console.log(`marcas coletadas: ${marks.length} (esperado ${checks.length})`)
form.flatten()
const pages = doc.getPages()
for (const m of marks) pages[m.pageIndex]?.drawCircle({ x: m.cx, y: m.cy, size: m.r, color: rgb(0, 0, 0) })

writeFileSync('test-dpifp-novo.pdf', await doc.save())
console.log('OK -> test-dpifp-novo.pdf')
