import test from 'node:test'
import assert from 'node:assert/strict'

import { addressPartsFromGeocodeResults, addressPatchFromPlace, matchCountryOption, matchStateOption, streetFromFormattedAddress, stripPlusCode } from '../utils/mapAddress.js'

const STATES = ['Delhi', 'Maharashtra', 'Odisha', 'Jammu and Kashmir', 'Dadra and Nagar Haveli and Daman and Diu', 'Puducherry', 'Uttarakhand']
const COUNTRIES = ['India', 'United States', 'United Arab Emirates', 'Singapore', 'United Kingdom']
const component = (long_name, ...types) => ({ long_name, short_name: long_name, types })

// A reverse-geocode answer shaped like Google's, for a spot in Kalyan.
const KALYAN = [
  {
    types: ['street_address'],
    formatted_address: '4RVP+6P5, Station Rd, Ram Baug, Kalyan, Maharashtra 421301, India',
    address_components: [
      component('4RVP+6P5', 'plus_code'),
      component('12', 'street_number'),
      component('Station Road', 'route'),
      component('Ram Baug', 'sublocality_level_1', 'sublocality', 'political'),
      component('Kalyan', 'locality', 'political'),
      component('Thane', 'administrative_area_level_2', 'political'),
      component('Maharashtra', 'administrative_area_level_1', 'political'),
      component('India', 'country', 'political'),
      component('421301', 'postal_code'),
    ],
  },
]

test('Plus Codes are removed from an address line', () => {
  assert.equal(stripPlusCode('4RVP+6P5, Station Rd, Kalyan'), 'Station Rd, Kalyan')
  assert.equal(stripPlusCode('Station Rd, 4RVP+6P5 Kalyan, Maharashtra'), 'Station Rd, Kalyan, Maharashtra')
  assert.equal(stripPlusCode('7JMF4RVP+6P5, Kalyan'), 'Kalyan')
  assert.equal(stripPlusCode('1 Demo Street, New Delhi'), '1 Demo Street, New Delhi')
  assert.equal(stripPlusCode('Shop 2+3, Main Road'), 'Shop 2+3, Main Road')
})

test('street part: house, street and area only - no city, state, PIN, country, Plus Code', () => {
  const parts = addressPartsFromGeocodeResults(KALYAN)
  assert.equal(parts.streetAddress, '12, Station Road, Ram Baug')
  assert.equal(parts.city, 'Kalyan')
  assert.equal(parts.state, 'Maharashtra')
  assert.equal(parts.pinZipCode, '421301')
  assert.equal(parts.country, 'India')
  assert.ok(!/\+/.test(parts.fullAddress), 'full address has no Plus Code')
  assert.equal(parts.fullAddress, 'Station Rd, Ram Baug, Kalyan, Maharashtra 421301, India')
})

test('patch for the Customer form: all five fields, matched to the dropdowns', () => {
  const patch = addressPatchFromPlace(addressPartsFromGeocodeResults(KALYAN), { states: STATES, countries: COUNTRIES })
  assert.deepEqual(patch, {
    street: '12, Station Road, Ram Baug',
    fullAddress: 'Station Rd, Ram Baug, Kalyan, Maharashtra 421301, India',
    city: 'Kalyan',
    pinZipCode: '421301',
    state: 'Maharashtra',
    country: 'India',
  })
})

test('a State or Country that is not in the dropdown is left out (so the form keeps its value)', () => {
  const place = { ...addressPartsFromGeocodeResults(KALYAN), state: 'Narnia', country: 'Atlantis' }
  const patch = addressPatchFromPlace(place, { states: STATES, countries: COUNTRIES })
  assert.ok(!('state' in patch) && !('country' in patch))
  assert.equal(patch.city, 'Kalyan')
})

test('pieces the geocoder did not return are absent from the patch, never blank', () => {
  const patch = addressPatchFromPlace({ lat: 1, lng: 2, city: '', state: '', country: '', pinZipCode: '', streetAddress: '', fullAddress: '' }, { states: STATES, countries: COUNTRIES })
  assert.deepEqual(patch, {})
  const onlyCity = addressPatchFromPlace({ city: 'Pune' }, { states: STATES, countries: COUNTRIES })
  assert.deepEqual(onlyCity, { city: 'Pune' })
  assert.deepEqual(addressPartsFromGeocodeResults([]), { city: '', state: '', country: '', pinZipCode: '', streetAddress: '', fullAddress: '', formattedAddress: '' })
})

test('state names Google spells differently still map to the dropdown value', () => {
  assert.equal(matchStateOption('Maharashtra', STATES), 'Maharashtra')
  assert.equal(matchStateOption('MAHARASHTRA', STATES), 'Maharashtra')
  assert.equal(matchStateOption('National Capital Territory of Delhi', STATES), 'Delhi')
  assert.equal(matchStateOption('NCT of Delhi', STATES), 'Delhi')
  assert.equal(matchStateOption('Orissa', STATES), 'Odisha')
  assert.equal(matchStateOption('Jammu & Kashmir', STATES), 'Jammu and Kashmir')
  assert.equal(matchStateOption('Daman and Diu', STATES), 'Dadra and Nagar Haveli and Daman and Diu')
  assert.equal(matchStateOption('Pondicherry', STATES), 'Puducherry')
  assert.equal(matchStateOption('State of Uttarakhand', STATES), 'Uttarakhand')
  assert.equal(matchStateOption('Bavaria', STATES), '')
  assert.equal(matchStateOption('', STATES), '')
  assert.equal(matchStateOption(undefined, STATES), '')
})

test('Company Settings style options ({ value, label }) return the option VALUE', () => {
  const countries = [{ value: 'india', label: 'India' }, { value: 'usa', label: 'United States' }, { value: 'uk', label: 'United Kingdom' }]
  assert.equal(matchCountryOption('India', countries), 'india')
  assert.equal(matchCountryOption('United States', countries), 'usa')
  assert.equal(matchCountryOption('United States of America', countries), 'usa')
  assert.equal(matchCountryOption('Nepal', countries), '')
  const states = [{ value: 'Delhi', label: 'Delhi' }]
  assert.equal(matchStateOption('Delhi', states), 'Delhi')
})

test('no street-level component: falls back to the readable address minus city, state, PIN, country and the Plus Code', () => {
  const rough = [
    { types: ['plus_code'], formatted_address: '4RVP+6P5, Kalyan, Maharashtra', address_components: [component('Kalyan', 'locality'), component('Maharashtra', 'administrative_area_level_1'), component('India', 'country')] },
    { types: ['route'], formatted_address: 'Station Rd, Kalyan, Maharashtra 421301, India', address_components: [component('Kalyan', 'locality'), component('Maharashtra', 'administrative_area_level_1'), component('India', 'country'), component('421301', 'postal_code')] },
  ]
  const parts = addressPartsFromGeocodeResults(rough)
  assert.equal(parts.streetAddress, 'Station Rd')
  assert.equal(parts.fullAddress, 'Station Rd, Kalyan, Maharashtra 421301, India')
  assert.equal(streetFromFormattedAddress('Kalyan, Maharashtra 421301, India', { city: 'Kalyan', state: 'Maharashtra', pinZipCode: '421301', country: 'India' }), '')
})

test('a Plus Code never ends up in the street line, even as a component', () => {
  const parts = addressPartsFromGeocodeResults([{ types: ['street_address'], formatted_address: '4RVP+6P5, Kalyan', address_components: [component('4RVP+6P5', 'premise'), component('Kalyan', 'locality')] }])
  assert.ok(!/\+/.test(parts.streetAddress))
})
