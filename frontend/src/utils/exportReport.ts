import type { RepairResponse } from '../types/api'

function buildSafeFilename(machineType: string, ext: string): string {
  const slug = (machineType || 'machinery')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `fieldfix_${slug || 'repair'}_report.${ext}`
}

export function buildMarkdownContent(result: RepairResponse): string {
  if (result.markdown_report && result.markdown_report.trim().length > 0) {
    return result.markdown_report
  }
  return [
    `# FieldFix AI Repair Report — ${result.machine_type}`,
    '',
    `**Reported Symptoms:** ${result.symptoms}`,
    `**Model:** ${result.model} | **Duration:** ${result.duration_seconds}s`,
    '',
    '## 1. Diagnosis',
    result.diagnosis,
    '',
    '## 2. Research & Safety',
    result.research,
    '',
    '## 3. Spare Parts',
    result.parts,
    '',
    '## 4. Service Plan',
    result.service,
  ].join('\n')
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  setTimeout(() => {
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }, 150)
}

export function downloadMarkdownReport(result: RepairResponse): string {
  const content = '\uFEFF' + buildMarkdownContent(result)
  const filename = buildSafeFilename(result.machine_type, 'md')
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  triggerBlobDownload(blob, filename)
  return filename
}

function stripMarkdown(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\r/g, '')
}

export async function exportReportToPdf(result: RepairResponse): Promise<string> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 42
  const maxWidth = pageWidth - margin * 2
  let y = 48

  const addPageIfNeeded = (neededHeight = 20) => {
    if (y + neededHeight > pageHeight - 44) {
      doc.addPage()
      y = 48
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(220, 100, 20)
  doc.text('FieldFix AI — Repair & Service Report', margin, y)
  y += 22

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(80, 80, 80)
  doc.text(`Machine: ${result.machine_type}  |  Model: ${result.model}  |  Duration: ${result.duration_seconds}s`, margin, y)
  y += 16

  const symptomLines = doc.splitTextToSize(`Symptoms: ${result.symptoms}`, maxWidth)
  doc.text(symptomLines, margin, y)
  y += symptomLines.length * 13 + 12

  const sections: [string, string][] = [
    ['1. Diagnosis', result.diagnosis],
    ['2. Research & Safety', result.research],
    ['3. Spare Parts', result.parts],
    ['4. Service Plan', result.service],
  ]

  for (const [heading, rawBody] of sections) {
    addPageIfNeeded(36)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(20, 20, 20)
    doc.text(heading, margin, y)
    y += 16

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(45, 45, 45)
    const lines = doc.splitTextToSize(stripMarkdown(rawBody), maxWidth) as string[]
    for (const line of lines) {
      addPageIfNeeded(14)
      doc.text(line, margin, y)
      y += 13
    }
    y += 10
  }

  const filename = buildSafeFilename(result.machine_type, 'pdf')
  doc.save(filename)
  return filename
}

export async function exportReportToExcel(result: RepairResponse): Promise<string> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()

  const summaryRows = [
    ['Field', 'Value'],
    ['Machine Type', result.machine_type],
    ['Symptoms', result.symptoms],
    ['AI Model', result.model],
    ['Duration (s)', result.duration_seconds],
    ['Executed Phases', (result.executed_phases ?? ['diagnosis', 'research', 'parts', 'service']).join(', ')],
  ]
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows)
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary')

  const phaseSheets: [string, string][] = [
    ['Diagnosis', result.diagnosis],
    ['Research & Safety', result.research],
    ['Spare Parts', result.parts],
    ['Service Plan', result.service],
  ]
  for (const [name, content] of phaseSheets) {
    const lines = stripMarkdown(content)
      .split('\n')
      .map((line) => [line.trim()])
      .filter((row) => row[0].length > 0)
    const ws = XLSX.utils.aoa_to_sheet([['Details'], ...lines])
    XLSX.utils.book_append_sheet(wb, ws, name)
  }

  const filename = buildSafeFilename(result.machine_type, 'xlsx')
  XLSX.writeFile(wb, filename)
  return filename
}
