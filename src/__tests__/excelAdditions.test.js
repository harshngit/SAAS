// Run with: npm run test:unit   (node's built-in test runner, no extra dependency)
import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeOptions, plainOption, lowercaseValueOption, titleCaseLabel } from '../utils/optionLists.js'
import { paymentMethodOptions, paymentMethodFilterOptions, getPaymentMethodFlags } from '../features/payments/paymentMethodUtils.js'
import { formFieldKey, FORM_FIELD_KEYS } from '../fieldSettings/formFieldKeys.js'

test('mergeOptions keeps every existing option in order and appends only new backend values', () => {
  const existing = [{ value: 'Retail', label: 'Retail' }, { value: 'VIP', label: 'VIP' }]
  const merged = mergeOptions(existing, ['retail', 'Premium', ' ', 'Franchise', 'premium'], plainOption)
  assert.deepEqual(merged.map((o) => o.value), ['Retail', 'VIP', 'Premium', 'Franchise'])
})

test('mergeOptions returns the same list when the backend sent nothing (failed call = no change)', () => {
  const existing = [{ value: 'a', label: 'A' }]
  assert.equal(mergeOptions(existing, null, plainOption), existing)
  assert.equal(mergeOptions(existing, undefined, plainOption), existing)
  assert.equal(mergeOptions(existing, [], plainOption), existing)
  assert.equal(mergeOptions(existing, ['A'], plainOption), existing)
})

test('lowercaseValueOption keeps the stored value lowercase and title-cases the label', () => {
  assert.deepEqual(lowercaseValueOption('walk-in customer'), { value: 'walk-in customer', label: 'Walk-in Customer' })
  assert.equal(lowercaseValueOption('  '), null)
  assert.equal(titleCaseLabel('export customer'), 'Export Customer')
})

test('payment methods: old six unchanged, seven new added, no duplicates', () => {
  const values = paymentMethodOptions.map((o) => o.value)
  assert.deepEqual(values.slice(0, 6), ['upi', 'card', 'cash', 'cod', 'bank_transfer', 'cheque'])
  for (const v of ['credit_card', 'debit_card', 'google_pay', 'phonepe', 'paytm', 'neft/rtgs/imps', 'credit_account']) {
    assert.ok(values.includes(v), `${v} missing`)
  }
  assert.equal(new Set(values).size, values.length)
  // every order payment_type must fit the backend's 20 character limit
  assert.ok(values.every((v) => v.length <= 20))
})

test('report / list payment filters stay at group level', () => {
  assert.deepEqual(paymentMethodFilterOptions.map((o) => o.value), ['upi', 'card', 'cash', 'cod', 'bank_transfer', 'cheque'])
})

test('new payment methods add no extra detail fields or required inputs', () => {
  for (const v of ['credit_card', 'debit_card', 'google_pay', 'phonepe', 'paytm', 'neft/rtgs/imps', 'credit_account']) {
    const f = getPaymentMethodFlags(v)
    assert.equal(f.showUpiFields || f.showCardFields || f.showCashFields || f.showCodFields || f.showReferenceField || f.requiresPendingStatus, false, v)
  }
  // existing behaviour untouched
  assert.equal(getPaymentMethodFlags('upi').showUpiFields, true)
  assert.equal(getPaymentMethodFlags('card').showCardFields, true)
  assert.equal(getPaymentMethodFlags('cod').requiresPendingStatus, true)
})

test('field settings: employee module maps to the backend catalog keys', () => {
  assert.equal(formFieldKey('employee', 'email'), 'contact_information.official_email')
  assert.equal(formFieldKey('employee', 'password'), 'login_security.password')
  assert.equal(formFieldKey('employee', 'name'), 'basic_information.display_name')
  assert.equal(formFieldKey('employee', 'employeeStatus'), 'employment_information.employee_status')
  assert.equal(formFieldKey('employee', 'dateOfBirth'), 'basic_information.date_of_birth')
  assert.equal(formFieldKey('customer', 'status'), 'basic_information.status')
  assert.ok(Object.keys(FORM_FIELD_KEYS.employee).length >= 40)
})
