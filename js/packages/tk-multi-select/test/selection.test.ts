import { describe, expect, it } from 'vitest'
import { check, locked, ordered, shown, solo, toggle } from '../src/selection.js'

const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const WEEKEND = ['sat', 'sun']

describe('ordered', () => {
  it("puts values in `all`'s order, once each, without unknown ones", () => {
    expect(ordered(ALL, ['sun', 'mon', 'sun', 'xyz', 'wed'])).toEqual(['mon', 'wed', 'sun'])
  })
})

describe('shown', () => {
  it('shows an empty selection as all, unless none is allowed', () => {
    expect(shown(ALL, [], 'all')).toEqual(ALL)
    expect(shown(ALL, [], 'lock')).toEqual(ALL)
    expect(shown(ALL, [], 'allow')).toEqual([])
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
  it('on unchecking the last item: all, the same, or none', () => {
    expect(toggle(ALL, ['wed'], ['wed'], 'all')).toEqual(ALL)
    expect(toggle(ALL, ['wed'], ['wed'], 'lock')).toEqual(['wed'])
    expect(toggle(ALL, ['wed'], ['wed'], 'allow')).toEqual([])
  })
  it('on unchecking a group that is the whole selection: the same', () => {
    expect(toggle(ALL, WEEKEND, WEEKEND, 'all')).toEqual(ALL)
    expect(toggle(ALL, WEEKEND, WEEKEND, 'lock')).toEqual(WEEKEND)
    expect(toggle(ALL, WEEKEND, WEEKEND, 'allow')).toEqual([])
  })
})

describe('locked', () => {
  it("is only under 'lock', for a row holding the whole selection", () => {
    expect(locked(['sat'], ['sat'], 'lock')).toBe(true)
    expect(locked(['sat'], WEEKEND, 'lock')).toBe(true)
    expect(locked(['sat', 'mon'], WEEKEND, 'lock')).toBe(false)
    expect(locked(['sat'], ['sat'], 'all')).toBe(false)
    expect(locked(['sat'], ['sat'], 'allow')).toBe(false)
  })
})

describe('solo', () => {
  it("selects just a row's values, in order", () => {
    expect(solo(ALL, ['sun', 'sat'])).toEqual(WEEKEND)
  })
})
