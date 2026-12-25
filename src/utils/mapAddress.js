// Turns what the map picker returns into values for the address fields of a form.
// Pure functions only (no React, no Google Maps), so they can be tested without a browser.
//
// The rule everywhere: a field is only in the result when the geocoder really gave a usable value for it
// (and, for State and Country, when that value matches an option the form's dropdown really has).
// A form applies the result with `{ ...current, ...patch }`, so a missing key leaves the field as it was -
// a field is never blanked.

// Google "Plus Codes" look like "4RVP+6P5" (global) or "4RVP+6P5 Kalyan" (short, with a place name).
// The alphabet has no vowels and no 0, 1, so ordinary words and numbers never match.
const PLUS_CODE = /(^|[\s,])[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}(?=$|[\s,])/gi

// Removes a Plus Code from an address line and tidies the commas and spaces it leaves behind.
export function stripPlusCode(text) {
  return String(text ?? '')
    .replace(PLUS_CODE, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/(,\s*){2,}/g, ', ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
}

const normalise = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// Names Google (or older maps) use that differ from the spelling in our State dropdown.
const STATE_ALIASES = {
  'orissa': 'odisha',
  'uttaranchal': 'uttarakhand',
  'pondicherry': 'puducherry',
  'nct of delhi': 'delhi',
  'national capital territory of delhi': 'delhi',
  'new delhi': 'delhi',
  'jammu and kashmir union territory': 'jammu and kashmir',
  'andaman and nicobar': 'andaman and nicobar islands',
  'daman and diu': 'dadra and nagar haveli and daman and diu',
  'dadra and nagar haveli': 'dadra and nagar haveli and daman and diu',
  'dadra and nagar haveli and daman and diu': 'dadra and nagar haveli and daman and diu',
  'the dadra and nagar haveli and daman and diu': 'dadra and nagar haveli and daman and diu',
}

const stripStatePrefix = (name) => name.replace(/^(state|union territory|ut) of /, '').replace(/ (state|union territory)$/, '')

// options: the dropdown's values (strings) or { value, label } objects.
// Returns the option VALUE to store, or '' when nothing in the dropdown matches.
export function matchStateOption(name, options) {
  const wanted = stripStatePrefix(normalise(name))
  if (!wanted) return ''
  const target = STATE_ALIASES[wanted] || wanted
  for (const option of options || []) {
    const value = typeof option === 'string' ? option : option?.value
    const label = typeof option === 'string' ? option : option?.label
    if ([value, label].some((text) => normalise(text) === target || normalise(text) === wanted)) return value
  }
  return ''
}

const COUNTRY_ALIASES = {
  'usa': 'united states',
  'us': 'united states',
  'united states of america': 'united states',
  'uk': 'united kingdom',
  'great britain': 'united kingdom',
  'uae': 'united arab emirates',
}

// Same idea as matchStateOption. `value` or `label` of an option may match ("India" or "india").
export function matchCountryOption(name, options) {
  const wanted = normalise(name)
  if (!wanted) return ''
  const target = COUNTRY_ALIASES[wanted] || wanted
  for (const option of options || []) {
    const value = typeof option === 'string' ? option : option?.value
    const label = typeof option === 'string' ? option : option?.label
    if ([value, label].some((text) => normalise(text) === target || normalise(text) === wanted)) return value
  }
  return ''
}

const STREET_TYPES = ['subpremise', 'premise', 'street_number', 'route', 'neighborhood', 'sublocality_level_3', 'sublocality_level_2', 'sublocality_level_1', 'sublocality']
const STREET_ORDER = Object.fromEntries(STREET_TYPES.map((type, index) => [type, index]))
const STREET_TYPE_SET = new Set(STREET_TYPES)

// The street part of an address from Google's address_components: house / building, street, then the
// neighbourhood / area - never the city, state, PIN or country (those have their own fields).
export function streetFromComponents(components) {
  const picked = []
  for (const component of components || []) {
    const type = (component.types || []).find((item) => STREET_TYPE_SET.has(item))
    if (!type || !component.long_name) continue
    picked.push({ order: STREET_ORDER[type], text: component.long_name })
  }
  // "12" + "MG Road" read better as "12, MG Road"; areas come after the street.
  const seen = new Set()
  return picked
    .sort((a, b) => a.order - b.order)
    .map((item) => stripPlusCode(item.text))
    .filter((text) => text && !seen.has(text.toLowerCase()) && seen.add(text.toLowerCase()))
    .join(', ')
}

// Fallback when Google gave no street-level component: the formatted address minus the Plus Code and minus
// the pieces that have their own fields (city, state, PIN, country).
export function streetFromFormattedAddress(formattedAddress, { city, state, pinZipCode, country } = {}) {
  const drop = [city, state, pinZipCode, country].map(normalise).filter(Boolean)
  const kept = stripPlusCode(formattedAddress)
    .split(',')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false
      const plain = normalise(part)
      if (drop.includes(plain)) return false
      // "Maharashtra 421301" - the state and PIN are written together
      if (state && pinZipCode && plain === normalise(`${state} ${pinZipCode}`)) return false
      return true
    })
  return kept.join(', ')
}

// The fields a form should change after "Use this location".
//   place   - what MapPickerModal returned: { lat, lng, streetAddress, fullAddress, city, state, country, pinZipCode }
//   options - { states, countries }: the dropdown options of that form (strings or { value, label })
// Result keys (only the ones that have a value): street, fullAddress, city, state, pinZipCode, country.
export function addressPatchFromPlace(place, { states = [], countries = [] } = {}) {
  const patch = {}
  const street = String(place?.streetAddress ?? '').trim()
  if (street) patch.street = street
  const fullAddress = stripPlusCode(place?.fullAddress || place?.formattedAddress)
  if (fullAddress) patch.fullAddress = fullAddress
  const city = String(place?.city ?? '').trim()
  if (city) patch.city = city
  const pin = String(place?.pinZipCode ?? '').trim()
  if (pin) patch.pinZipCode = pin
  const state = matchStateOption(place?.state, states)
  if (state) patch.state = state
  const country = matchCountryOption(place?.country, countries)
  if (country) patch.country = country
  return patch
}

// Turns a Google geocoder result into the simple address pieces our forms use.
export function addressPartsFromGeocode(result) {
  const parts = {}
  for (const component of result?.address_components || []) {
    const types = component.types || []
    if (types.includes('locality')) parts.city = component.long_name
    else if (!parts.city && types.includes('administrative_area_level_3')) parts.city = component.long_name
    else if (!parts.city && types.includes('administrative_area_level_2')) parts.city = component.long_name
    if (types.includes('administrative_area_level_1')) parts.state = component.long_name
    if (types.includes('country')) parts.country = component.long_name
    if (types.includes('postal_code')) parts.pinZipCode = component.long_name
  }
  parts.formattedAddress = result?.formatted_address || ''
  return parts
}

// Reverse geocoding returns several results for one point: the first is often only a Plus Code
// ("plus_code") or a very rough area, while a later one carries the street and house details. This reads
// them all and keeps, for each piece, the first value found - so the city/state/PIN/country come from the
// best result and the street from the first result that really has one.
//
// Returns { city, state, country, pinZipCode, streetAddress, fullAddress, formattedAddress } - any piece the
// geocoder did not give is an empty string. `fullAddress` is the formatted address without its Plus Code.
export function addressPartsFromGeocodeResults(results) {
  const list = Array.isArray(results) ? results.filter(Boolean) : []
  const merged = { city: '', state: '', country: '', pinZipCode: '', streetAddress: '', fullAddress: '', formattedAddress: '' }
  const readable = list.find((result) => !(result.types || []).includes('plus_code')) || list[0]
  for (const result of list) {
    const parts = addressPartsFromGeocode(result)
    for (const key of ['city', 'state', 'country', 'pinZipCode']) {
      if (!merged[key] && parts[key]) merged[key] = parts[key]
    }
    if (!merged.streetAddress) merged.streetAddress = streetFromComponents(result.address_components)
  }
  merged.formattedAddress = list[0]?.formatted_address || ''
  merged.fullAddress = stripPlusCode(readable?.formatted_address || '')
  // No street-level component anywhere: fall back to the readable address minus the pieces that have their own fields.
  if (!merged.streetAddress && merged.fullAddress) {
    merged.streetAddress = streetFromFormattedAddress(merged.fullAddress, merged)
  }
  return merged
}
