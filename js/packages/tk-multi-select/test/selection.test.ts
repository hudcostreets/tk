import { describe, expect, it } from 'vitest'
import { check, locked, ordered, same, shown, solo, toggle } from '../src/selection.js'

const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const WEEKEND = ['sat', 'sun']
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri']

describe('ordered', () => {
  it("puts values in `all`'s order, once each, without unknown ones", () => {
    expect(ordered(ALL, ['sun', 'mon', 'sun', 'xyz', 'wed'])).toEqual(['mon', 'wed', 'sun'])
  })
})

describe('same', () => {
  it('compares values, not order or repeats', () => {
    expect([same(['a', 'b'], ['b', 'a']), same(['a', 'a'], ['a']), same(['a'], ['a', 'b']), same(['a', 'c'], ['a', 'b'])])
      .toEqual([true, true, false, false])
  })
})

describe('shown', () => {
  it('shows an empty selection as all, or the defaults, unless none is allowed', () => {
    expect(shown(ALL, [], 'all')).toEqual(ALL)
    expect(shown(ALL, [], 'lock')).toEqual(ALL)
    expect(shown(ALL, [], 'allow')).toEqual([])
    expect(shown(ALL, [], 'default', ['fri', 'mon'])).toEqual(['mon', 'fri'])
    expect(shown(ALL, [], 'default')).toEqual(ALL)
    expect(shown(ALL, [], 'all', WEEKDAYS)).toEqual(ALL)
  })
  it('orders a non-empty one', () => {
    expect(shown(ALL, ['sun', 'mon'], 'all')).toEqual(['mon', 'sun'])
  })
})

describe('check', () => {
  it('is on, off, or some', () => {
    expect([[], ['sat'], ['sat', 'sun', 'mon']].map(s => check(s, WEEKEND))).toEqual(['off', 'some', 'on'])
  })
})

describe('toggle', () => {
  it('unchecks an item, keeping the order', () => {
    expect(toggle(ALL, ['mon', 'tue', 'sat'], ['tue'], 'all')).toEqual(['mon', 'sat'])
  })
  it('checks an item into its place', () => {
    expect(toggle(ALL, ['sun', 'mon'], ['wed'], 'all')).toEqual(['mon', 'wed', 'sun'])
  })
  it("completes a partly selected group, and unchecks a full one", () => {
    expect(toggle(ALL, ['mon', 'sat'], WEEKEND, 'all')).toEqual(['mon', 'sat', 'sun'])
    expect(toggle(ALL, ['mon', 'sat', 'sun'], WEEKEND, 'all')).toEqual(['mon'])
  })
  it('on unchecking the last item: all, the defaults, the same, or none', () => {
    expect(toggle(ALL, ['wed'], ['wed'], 'all')).toEqual(ALL)
    expect(toggle(ALL, ['sat'], ['sat'], 'default', WEEKDAYS)).toEqual(WEEKDAYS)
    expect(toggle(ALL, ['wed'], ['wed'], 'lock')).toEqual(['wed'])
    expect(toggle(ALL, ['wed'], ['wed'], 'allow')).toEqual([])
  })
  it('on unchecking a group that is the whole selection: the same', () => {
    expect(toggle(ALL, WEEKEND, WEEKEND, 'all')).toEqual(ALL)
    expect(toggle(ALL, WEEKEND, WEEKEND, 'default', WEEKDAYS)).toEqual(WEEKDAYS)
    expect(toggle(ALL, WEEKEND, WEEKEND, 'lock')).toEqual(WEEKEND)
    expect(toggle(ALL, WEEKEND, WEEKEND, 'allow')).toEqual([])
  })
})

describe('locked', () => {
  it("is a checked row that unchecking wouldn't change", () => {
    const cases: [string[], string[], Parameters<typeof locked>[3], string[]?][] = [
      [['sat'], ['sat'], 'lock'],
      [WEEKEND, WEEKEND, 'lock'],
      [['sat', 'mon'], WEEKEND, 'lock'],
      [['sat', 'sun', 'mon'], WEEKEND, 'lock'],
      [['sat'], ['sat'], 'all'],
      [ALL, ALL, 'all'],
      [['mon'], ['mon'], 'default', WEEKDAYS],
      [WEEKDAYS, WEEKDAYS, 'default', WEEKDAYS],
      [ALL, ALL, 'allow'],
    ]
    expect(cases.map(([selected, values, empty, defaults]) => locked(ALL, selected, values, empty, defaults))).toEqual([
      true, true, false, false,
      false, true,
      false, true,
      false,
    ])
  })
})

describe('solo', () => {
  it("selects just a row's values, in order", () => {
    expect(solo(ALL, ['sun', 'sat'])).toEqual(WEEKEND)
  })
})
