// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { cloneElement, useState, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { MultiSelect, type MultiSelectProps, type TipProps } from '../src/index.js'

afterEach(cleanup)

type Day = 'mon' | 'tue' | 'wed' | 'sat' | 'sun' | 'hol'
const ITEMS = [
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday', href: '/days/wed' },
  { value: 'sat', label: 'Saturday', color: 'teal' },
  { value: 'sun', label: 'Sunday', color: 'teal' },
  { value: 'hol', label: 'Holiday' },
] as const
const WEEKEND = { label: 'Weekend', values: ['sat', 'sun'] as Day[], color: 'teal' }

/** A `MultiSelect` that keeps its own state, and shows it in an `<output>`. */
function Days({ initial = [], ...props }: Partial<MultiSelectProps<Day>> & { initial?: Day[] }) {
  const [selected, setSelected] = useState<Day[]>(initial)
  return (
    <>
      <MultiSelect<Day> items={ITEMS} selected={selected} onChange={setSelected} label="Days" {...props} />
      <output>{selected.join(' ')}</output>
    </>
  )
}

const output = () => screen.getByRole('status').textContent
const button = () => screen.getByRole('button', { name: /^Days:/ })

/** Each checkbox in the open list (or `within`): its label, "on" / "off" / "some", and whether it's locked. */
function rows(within: Element = screen.getByRole('dialog')): string[] {
  return [...within.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(input => {
    const state = input.indeterminate ? 'some' : input.checked ? 'on' : 'off'
    return `${input.closest('label')!.textContent}: ${state}${input.disabled ? ', locked' : ''}`
  })
}

async function open(ui: ReactNode) {
  const user = userEvent.setup()
  render(ui)
  await user.click(button())
  return user
}

describe('MultiSelect', () => {
  it('lists group sections, then the items, with nested groups among them', async () => {
    await open(<Days
      initial={['mon', 'sat']}
      groupSections={[{ heading: 'Kinds', groups: [{ label: 'Weekdays', values: ['mon', 'tue', 'wed'] }] }]}
      nestedGroups={[WEEKEND]}
    />)
    expect(rows()).toEqual([
      'All Days: some',
      'Weekdays: some',
      'Monday: on',
      'Tuesday: off',
      'Wednesday: off',
      'Weekend: some',
      'Saturday: on',
      'Sunday: off',
      'Holiday: off',
    ])
    // The "All" row first
    expect([...screen.getByRole('dialog').querySelectorAll('.tk-ms-row')].map(r => r.hasAttribute('data-nested')))
      .toEqual([false, false, false, false, false, false, true, true, false])
    expect(screen.getAllByRole('group').map(g => g.getAttribute('aria-label'))).toEqual(['Kinds', 'Days'])
  })

  it('a group checkbox completes a partial group, then clears it', async () => {
    const user = await open(<Days initial={['mon', 'sat']} nestedGroups={[WEEKEND]} />)
    await user.click(screen.getByLabelText('Weekend'))
    expect(output()).toBe('mon sat sun')
    await user.click(screen.getByLabelText('Weekend'))
    expect(output()).toBe('mon')
  })

  it('"only" buttons, and swatches, select just their row', async () => {
    const user = await open(<Days nestedGroups={[WEEKEND]} />)
    await user.click(screen.getByRole('button', { name: 'Only Weekend' }))
    expect(output()).toBe('sat sun')
    await user.click(screen.getByRole('button', { name: 'Only Tuesday' }))
    expect(output()).toBe('tue')
    await user.click(screen.getByLabelText('Sunday').parentElement!.querySelector('.tk-ms-swatch')!)
    expect(output()).toBe('sun')
  })

  describe('unchecking the last item', () => {
    it("'all' (default): all again", async () => {
      const user = await open(<Days initial={['tue']} />)
      await user.click(screen.getByLabelText('Tuesday'))
      expect(output()).toBe('mon tue wed sat sun hol')
      expect(rows()[0]).toBe('All Days: on, locked')
    })

    it("'lock': can't", async () => {
      await open(<Days initial={['sat', 'sun']} nestedGroups={[WEEKEND]} empty="lock" />)
      expect(rows()).toEqual([
        'All Days: some',
        'Monday: off',
        'Tuesday: off',
        'Wednesday: off',
        'Weekend: on, locked',
        'Saturday: on',
        'Sunday: on',
        'Holiday: off',
      ])
    })

    it("'default': the defaults again, and so does the top row", async () => {
      const user = await open(<Days initial={['tue']} defaults={['mon', 'tue', 'wed']} empty="default" />)
      await user.click(screen.getByLabelText('Tuesday'))
      expect(output()).toBe('mon tue wed')
      await user.click(screen.getByLabelText('All Days'))
      expect(output()).toBe('mon tue wed sat sun hol')
      await user.click(screen.getByLabelText('All Days'))
      expect(output()).toBe('mon tue wed')
    })

    it("'allow': none, and the top row clears them all", async () => {
      const user = await open(<Days initial={['tue']} empty="allow" />)
      await user.click(screen.getByLabelText('Tuesday'))
      expect(output()).toBe('')
      expect(button().textContent).toBe('Days: No Days▾')
      await user.click(screen.getByLabelText('All Days'))
      expect(output()).toBe('mon tue wed sat sun hol')
      await user.click(screen.getByLabelText('All Days'))
      expect(output()).toBe('')
    })
  })

  it('an empty selection shows as all', async () => {
    await open(<Days />)
    expect(button().textContent).toBe('Days: All Days▾')
    expect(rows()).toEqual([
      'All Days: on, locked',
      'Monday: on',
      'Tuesday: on',
      'Wednesday: on',
      'Saturday: on',
      'Sunday: on',
      'Holiday: on',
    ])
  })

  it("the button's text: a count, the one item, or the caller's", () => {
    const { rerender } = render(<MultiSelect<Day> items={ITEMS} selected={['mon', 'tue']} onChange={() => {}} label="Days" />)
    expect(button().textContent).toBe('Days: 2 Days▾')
    expect(button().hasAttribute('data-filtered')).toBe(true)
    rerender(<MultiSelect<Day> items={ITEMS} selected={['hol']} onChange={() => {}} label="Days" />)
    expect(button().textContent).toBe('Days: Holiday▾')
    rerender(<MultiSelect<Day> items={ITEMS} selected={['sat', 'sun']} onChange={() => {}} label="Days" summary={s => s.length === 2 && s.includes('sat') && s.includes('sun') ? 'Weekend' : undefined} />)
    expect(button().textContent).toBe('Days: Weekend▾')
  })

  it('looks filtered when the selection differs from `defaults` (default: all)', () => {
    const filtered = (props: Partial<MultiSelectProps<Day>>) => {
      cleanup()
      render(<MultiSelect<Day> items={ITEMS} selected={[]} onChange={() => {}} label="Days" {...props} />)
      return button().hasAttribute('data-filtered')
    }
    const weekdays: Day[] = ['mon', 'tue', 'wed']
    expect([
      filtered({}),
      filtered({ selected: weekdays }),
      filtered({ selected: ['wed', 'tue', 'mon'], defaults: weekdays }),
      filtered({ selected: [], defaults: weekdays }),
      filtered({ selected: [], defaults: weekdays, empty: 'default' }),
      filtered({ selected: ['mon'], defaults: weekdays }),
    ]).toEqual([false, true, false, true, false, true])
  })

  it('puts `panelProps` on the list', async () => {
    await open(<Days panelProps={{ 'data-keep-pin': '', className: 'mine', title: 'Days list' }} />)
    const panel = screen.getByRole('dialog')
    expect([panel.className, panel.getAttribute('data-keep-pin'), panel.title, panel.getAttribute('aria-label')])
      .toEqual(['tk-ms-panel mine', '', 'Days list', 'Days'])
  })

  it('Escape closes it, and focus goes back to the button', async () => {
    const user = await open(<Days />)
    expect(button().getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBe(null)
    expect(button().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button())
  })

  it('a click outside closes it', async () => {
    const user = await open(<Days />)
    await user.click(screen.getByRole('status'))
    expect(screen.queryByRole('dialog')).toBe(null)
  })

  it("doesn't open while disabled", async () => {
    await open(<Days disabled />)
    expect(screen.queryByRole('dialog')).toBe(null)
  })

  it('links items with an `href`, by default and by `renderLink`', async () => {
    await open(<Days />)
    expect(screen.getAllByRole('link').map(a => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([['Open Wednesday', '/days/wed']])
    cleanup()
    await open(<Days renderLink={item => <a href={`#${item.value}`}>page</a>} />)
    expect(screen.getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([['page', '#wed']])
  })

  it("wraps items' and groups' labels in `Tip`, if they have a `tip`", async () => {
    const Tip = ({ content, children }: TipProps) => <span data-tip={String(content)}>{children}</span>
    await open(<Days
      Tip={Tip}
      items={ITEMS.map(i => i.value === 'hol' ? { ...i, tip: 'A tip' } : i)}
      groupSections={[{ groups: [{ label: 'Weekdays', values: ['mon', 'tue', 'wed'], tip: 'Monday to Wednesday' }] }]}
    />)
    expect([...document.querySelectorAll('[data-tip]')].map(t => [t.getAttribute('data-tip'), t.textContent])).toEqual([
      ['Monday to Wednesday', 'Weekdays'],
      ['A tip', 'Holiday'],
    ])
  })

  it('tells `onOpenChange` when it opens and closes', async () => {
    const calls: boolean[] = []
    const user = await open(<Days onOpenChange={open => calls.push(open)} />)
    await user.keyboard('{Escape}')
    await user.click(button())
    await user.click(screen.getByRole('status'))
    expect(calls).toEqual([true, false, true, false])
  })
})

describe('inline', () => {
  it('lists the rows in place, in a fieldset named by `label` or `legend`, with no button or portal', async () => {
    const user = userEvent.setup()
    render(<Days inline nestedGroups={[WEEKEND]} initial={['mon']} />)
    const list = screen.getByRole('group', { name: 'Days' })
    const before = rows(list)
    await user.click(screen.getByRole('checkbox', { name: 'Tuesday' }))
    await user.click(screen.getByRole('button', { name: 'Only Weekend' }))
    expect([
      list.tagName,
      list.className,
      screen.queryByRole('button', { name: /^Days:/ }),
      screen.queryByRole('dialog'),
      before,
      output(),
    ]).toEqual([
      'FIELDSET',
      'tk-ms-list',
      null,
      null,
      ['All Days: some', 'Monday: on', 'Tuesday: off', 'Wednesday: off', 'Weekend: off', 'Saturday: off', 'Sunday: off', 'Holiday: off'],
      'sat sun',
    ])
    cleanup()
    render(<Days inline legend="Day of week" />)
    expect(screen.getByRole('group', { name: 'Day of week' }).querySelector('legend')!.textContent).toBe('Day of week')
  })
})

describe('row content', () => {
  const MAKES = [
    { value: 'ford', label: 'Ford', detail: '1.2M' },
    { value: 'kia', label: 'Kia', detail: '310k' },
    { value: 'saab', label: 'Saab' },
  ] as const
  type Make = typeof MAKES[number]['value']

  /** Each row's label parts: its text, then its detail. */
  function parts(within: Element) {
    return [...within.querySelectorAll('.tk-ms-row label')].map(l => [...l.querySelectorAll('.tk-ms-text, .tk-ms-detail, .mine')].map(e => e.textContent))
  }

  it("shows an item's `detail` after its label, and marks item rows with their value", () => {
    render(<MultiSelect<Make> inline items={MAKES} selected={[]} onChange={() => {}} label="Makes" />)
    const list = screen.getByRole('group')
    expect([parts(list), [...list.querySelectorAll('.tk-ms-row')].map(r => r.getAttribute('data-value'))]).toEqual([
      [[], ['Ford', '1.2M'], ['Kia', '310k'], ['Saab']],
      [null, 'ford', 'kia', 'saab'],
    ])
  })

  it('`renderItem` draws the label part, given the item, whether it is checked, and the stock node', async () => {
    const user = userEvent.setup()
    const seen: string[] = []
    function Makes() {
      const [selected, setSelected] = useState<Make[]>(['kia'])
      return (
        <MultiSelect<Make>
          inline
          items={MAKES}
          selected={selected}
          onChange={setSelected}
          empty="allow"
          label="Makes"
          renderItem={({ item, checked, defaultNode }) => {
            seen.push(`${item.value} ${checked ? 'on' : 'off'}`)
            return item.value === 'saab' ? <span className="mine">Saab (gone)</span> : defaultNode
          }}
        />
      )
    }
    render(<Makes />)
    const first = seen.splice(0)
    await user.click(screen.getByRole('checkbox', { name: 'Saab (gone)' }))
    expect([first, seen, parts(screen.getByRole('group'))]).toEqual([
      ['ford off', 'kia on', 'saab off'],
      ['ford off', 'kia on', 'saab on'],
      [[], ['Ford', '1.2M'], ['Kia', '310k'], ['Saab (gone)']],
    ])
  })
})

describe('searchable', () => {
  it('filters rows by label, case-insensitively, starting with focus in the box', async () => {
    const user = await open(<Days searchable nestedGroups={[WEEKEND]} groupSections={[{ groups: [{ label: 'Weekdays', values: ['mon', 'tue', 'wed'] }] }]} />)
    const box = screen.getByRole('searchbox', { name: 'Search Days' })
    const focused = document.activeElement === box
    await user.keyboard('SU')
    const su = rows()
    await user.clear(box)
    await user.keyboard('week')
    expect([focused, su, rows()]).toEqual([
      true,
      // A nested group's row comes with its matching members
      ['All matching: on', 'Weekend: on', 'Sunday: on'],
      ['All matching: on', 'Weekdays: on', 'Weekend: on', 'Saturday: on', 'Sunday: on'],
    ])
  })

  it('with a query, the all row and its "only" act on the matching items', async () => {
    const user = await open(<Days searchable initial={['mon', 'hol']} />)
    await user.keyboard('day')
    await user.click(screen.getByRole('button', { name: 'Only the Days matching' }))
    const only = output()
    await user.clear(screen.getByRole('searchbox'))
    await user.keyboard('t')
    await user.click(screen.getByRole('checkbox', { name: 'All matching' }))
    // "t": Tuesday, Saturday; all were on, so they leave
    expect([only, output()]).toEqual(['mon tue wed sat sun hol', 'mon wed sun hol'])
  })

  it('says when nothing matches; ArrowDown goes to the first row that can take focus; closing clears the query', async () => {
    // All are on, so the "All" row is locked: ArrowDown skips it
    const user = await open(<Days searchable />)
    await user.keyboard('zz')
    const none = screen.getByRole('dialog').querySelector('.tk-ms-none')?.textContent
    await user.clear(screen.getByRole('searchbox'))
    await user.keyboard('{ArrowDown}')
    const first = (document.activeElement as HTMLInputElement).closest('label')?.textContent
    await user.keyboard('{Escape}')
    await user.click(button())
    expect([none, first, (screen.getByRole('searchbox') as HTMLInputElement).value]).toEqual(['No matches', 'Monday', ''])
  })

  it('Escape in the box closes the list', async () => {
    const user = await open(<Days searchable />)
    await user.keyboard('mo{Escape}')
    expect([screen.queryByRole('dialog'), document.activeElement === button()]).toEqual([null, true])
  })

  it('a number shows the box only past that many items', async () => {
    await open(<Days searchable={6} />)
    const at = screen.queryByRole('searchbox')
    cleanup()
    await open(<Days searchable={5} />)
    expect([at, screen.queryByRole('searchbox') !== null]).toEqual([null, true])
  })
})

describe('header and footer', () => {
  it('go inside the list, above and below the rows, in a dropdown or in place', async () => {
    const content = (root: Element) => [...root.children].map(e => e.className.split(' ')[0])
    await open(<Days header={<b>Map</b>} footer={<b>Reset</b>} searchable />)
    const dropdown = content(screen.getByRole('dialog'))
    cleanup()
    render(<Days inline header={<b>Map</b>} footer={<b>Reset</b>} />)
    const list = content(screen.getByRole('group', { name: 'Days' }))
    expect([dropdown, list, screen.getByText('Map').closest('.tk-ms-header') !== null]).toEqual([
      ['tk-ms-header', 'tk-ms-search', 'tk-ms-row', 'tk-ms-section', 'tk-ms-footer'],
      ['tk-ms-legend', 'tk-ms-header', 'tk-ms-row', 'tk-ms-section', 'tk-ms-footer'],
      true,
    ])
  })
})

describe('disabled with a reason', () => {
  /** Marks its child with the tip, as a tooltip would wrap it. */
  const MarkTip = ({ content, children }: TipProps) => cloneElement(children as ReactElement<{ 'data-tip': unknown }>, { 'data-tip': content })
  const REASON = 'Stacked by make: victim type is fixed'

  it("doesn't open, but takes focus, says why in `title` and to screen readers", async () => {
    const user = userEvent.setup()
    render(<Days disabled={REASON} />)
    await user.tab()
    const b = button() as HTMLButtonElement
    await user.click(b)
    const described = document.getElementById(b.getAttribute('aria-describedby')!)?.textContent
    expect([screen.queryByRole('dialog'), document.activeElement === b, b.disabled, b.getAttribute('aria-disabled'), b.title, described])
      .toEqual([null, true, false, 'true', REASON, REASON])
  })

  it('shows the reason through `Tip` when given', async () => {
    render(<Days disabled={REASON} Tip={MarkTip} />)
    expect([button().dataset.tip, button().title]).toEqual([REASON, ''])
  })

  it('in place, disables the fieldset, with the reason', () => {
    render(<Days inline disabled={REASON} />)
    const list = screen.getByRole('group', { name: 'Days' }) as HTMLFieldSetElement
    expect([list.disabled, list.title, document.getElementById(list.getAttribute('aria-describedby')!)?.textContent])
      .toEqual([true, REASON, REASON])
  })
})
