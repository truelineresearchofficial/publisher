import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Indexing from './Indexing'
import { INDEXING_STATUS } from '../lib/content'

function renderPage() {
  return render(
    <MemoryRouter>
      <Indexing />
    </MemoryRouter>,
  )
}

describe('Indexing — honest, labelled roadmap (no overclaiming)', () => {
  it('renders every entry from INDEXING_STATUS with its real name and state label', () => {
    renderPage()

    for (const entry of INDEXING_STATUS) {
      expect(screen.getByText(entry.name)).toBeInTheDocument()
    }
    // Every state in the data appears as a visible badge somewhere on the page.
    const states = new Set(INDEXING_STATUS.map((e) => e.state))
    for (const state of states) {
      expect(screen.getAllByText(state).length).toBeGreaterThan(0)
    }
  })

  it('never claims Scopus or Web of Science indexing as a settled fact — both show "Roadmap"', () => {
    renderPage()

    const scopusRow = screen.getByText('Scopus').closest('div')!.parentElement!
    expect(scopusRow.textContent).toContain('Roadmap')
    expect(scopusRow.textContent).not.toMatch(/scopus indexed/i)

    const wosRow = screen.getByText(/Web of Science/).closest('div')!.parentElement!
    expect(wosRow.textContent).toContain('Roadmap')
    expect(wosRow.textContent).not.toMatch(/web of science indexed/i)
  })

  it('does not render the old hardcoded "Peer-Reviewed Journal" indexing-table row', () => {
    renderPage()
    // Peer review is a real, separate claim made elsewhere on the site —
    // it should not be mixed into this specific indexing-status table.
    expect(screen.queryByText('Peer-Reviewed Journal')).not.toBeInTheDocument()
  })
})
