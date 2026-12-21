// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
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

/** Each checkbox in the open list: its label, "on" / "off" / "some", and whether it's locked. */
function rows(): string[] {
  return [...screen.getByRole('dialog').querySelectorAll('input')].map(input => {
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
    expect([...screen.getByRole('dialog').querySelectorAll('.tk-ms-row')].map(r => r.hasAttribute('data-nested')))
      .toEqual([false, false, false, false, false, true, true, false])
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

  it("wraps items' labels in `Tip`, if they have a `tip`", async () => {
    const Tip = ({ content, children }: TipProps) => <span data-tip={String(content)}>{children}</span>
    await open(<Days Tip={Tip} items={ITEMS.map(i => i.value === 'hol' ? { ...i, tip: 'A tip' } : i)} />)
    expect([...document.querySelectorAll('[data-tip]')].map(t => [t.getAttribute('data-tip'), t.textContent])).toEqual([['A tip', 'Holiday']])
  })
})
