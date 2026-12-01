// Staff have First/Last name plus a Display Name (what lists, search and the header show). The Display
// Name follows "First Last" until someone gives it a different value, so renaming a person renames them
// everywhere without touching a deliberately chosen display name.
const tidy = (value) => String(value || '').replace(/\s+/g, ' ').trim()

export const composeStaffName = (firstName, lastName) => tidy(`${firstName || ''} ${lastName || ''}`)

export const displayNameFollowsNames = ({ name, firstName, lastName }) =>
  !tidy(name) || tidy(name) === composeStaffName(firstName, lastName)
