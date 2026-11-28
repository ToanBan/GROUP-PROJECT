import { useEffect, useState } from 'react'
import {
  exportProjectPresentationRequest,
  getPresentationTemplatesRequest,
  type PresentationTemplateApi,
} from '../api/projects'

type Props = {
  projectId: string
  projectName: string
  completedTaskCount: number
  onClose: () => void
}

function getDownloadFilename(projectName: string) {
  const safeName = projectName
    .replace(/[<>:"/\\|?*]/g, '-')
    .split('')
    .map((character) => character.charCodeAt(0) < 32 ? '-' : character)
    .join('')
    .trim()
    .replace(/\s+/g, '-')
  return `${safeName || 'project'}.pptx`
}

export function PresentationExportModal({
  projectId,
  projectName,
  completedTaskCount,
  onClose,
}: Props) {
  const [templates, setTemplates] = useState<PresentationTemplateApi[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [loadingTemplates, setLoadingTemplates] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void getPresentationTemplatesRequest()
      .then((result) => {
        if (!active) return
        setTemplates(result)
        setSelectedTemplateId(result.find((template) => template.id === 'modern-tech')?.id ?? result[0]?.id ?? '')
        if (result.length === 0) setError('Hiện chưa có template trình bày.')
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Không thể tải danh sách template.')
        }
      })
      .finally(() => {
        if (active) setLoadingTemplates(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !exporting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [exporting, onClose])

  async function exportPresentation() {
    if (!selectedTemplateId) return
    setExporting(true)
    setError(null)
    try {
      const file = await exportProjectPresentationRequest(projectId, selectedTemplateId)
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = getDownloadFilename(projectName)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể xuất PowerPoint.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div
      className="modal-backdrop presentation-export-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !exporting) onClose()
      }}
    >
      <section
        className="presentation-export-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="presentation-export-title"
        aria-busy={loadingTemplates || exporting}
      >
        <header className="presentation-export-heading">
          <div>
            <p>TRÌNH BÀY DỰ ÁN</p>
            <h2 id="presentation-export-title">Xuất PowerPoint</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Đóng" onClick={onClose} disabled={exporting}>
            ×
          </button>
        </header>
        <p className="presentation-export-intro">
          Chọn giao diện cho “{projectName}”. Bản trình bày gồm tổng quan dự án và {completedTaskCount} công việc đã hoàn thành.
        </p>

        {loadingTemplates
          ? <p className="presentation-export-status">Đang tải template...</p>
          : <div className="presentation-template-grid" role="radiogroup" aria-label="Chọn template PowerPoint">
            {templates.map((template) => (
              <label
                className={selectedTemplateId === template.id
                  ? 'presentation-template-card selected'
                  : 'presentation-template-card'}
                key={template.id}
              >
                <input
                  type="radio"
                  name="presentation-template"
                  value={template.id}
                  checked={selectedTemplateId === template.id}
                  onChange={() => setSelectedTemplateId(template.id)}
                />
                <img
                  src={`/presentation-templates/${template.preview}`}
                  alt={`Xem trước ${template.name}`}
                />
                <span className="presentation-template-name">{template.name}</span>
                <span className="presentation-template-description">{template.description}</span>
                <span className="presentation-template-colors" aria-hidden="true">
                  {template.colors.map((color) => (
                    <span key={color} style={{ backgroundColor: color }} />
                  ))}
                </span>
              </label>
            ))}
          </div>}

        {error && <p className="presentation-export-error" role="alert">{error}</p>}
        {!loadingTemplates && completedTaskCount === 0 && (
          <p className="presentation-export-status">
            Chưa có công việc hoàn thành; file vẫn sẽ có trang bìa và tổng quan dự án.
          </p>
        )}

        <footer className="presentation-export-actions">
          <button type="button" className="button button-outline" onClick={onClose} disabled={exporting}>
            Hủy
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void exportPresentation()}
            disabled={loadingTemplates || !selectedTemplateId || exporting}
          >
            {exporting ? 'Đang tạo file...' : 'Tải PowerPoint'}
          </button>
        </footer>
      </section>
    </div>
  )
}
