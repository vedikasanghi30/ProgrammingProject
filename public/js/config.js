// UI-only configuration per entity (columns, icons, dependent dropdowns).
// Field definitions themselves (labels, required, types) come from /api/schema.
import { stars } from './ui.js';

export const ENTITY_UI = {
  'hotel-branches': {
    icon: 'bi-building', plural: 'Hotel branches', singular: 'hotel branch',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'city', label: 'City' },
      { key: 'address', label: 'Address' },
    ],
  },
  customers: {
    icon: 'bi-people', plural: 'Customers', singular: 'customer',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'passport_id', label: 'Passport ID' },
    ],
  },
  employees: {
    icon: 'bi-person-badge', plural: 'Employees', singular: 'employee',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'hotel_branch_name', label: 'Hotel branch' },
    ],
  },
  stays: {
    icon: 'bi-calendar-check', plural: 'Stays', singular: 'stay',
    columns: [
      { key: 'customer_name', label: 'Customer' },
      { key: 'hotel_branch_name', label: 'Hotel branch' },
      { key: 'start_date', label: 'Start' },
      { key: 'end_date', label: 'End' },
    ],
  },
  reviews: {
    icon: 'bi-star', plural: 'Reviews', singular: 'review',
    columns: [
      { key: 'customer_name', label: 'Customer' },
      { key: 'hotel_branch_name', label: 'Hotel branch' },
      { key: 'employee_name', label: 'Reviewed by' },
      { key: 'rating', label: 'Rating', render: (r) => stars(r.rating), sortValue: (r) => r.rating },
      { key: 'comment', label: 'Comment', cellClass: 'comment-cell' },
    ],
    widgets: { rating: 'stars', comment: 'textarea' },
    // Dropdown options narrowed by another field's current value.
    filters: {
      stay_id: { by: 'customer_id', column: 'customer_id' },
      employee_id: { by: 'hotel_branch_id', column: 'hotel_branch_id' },
    },
    // Picking a stay fills in its hotel branch.
    autofill: { stay_id: { target: 'hotel_branch_id', column: 'hotel_branch_id' } },
  },
};
