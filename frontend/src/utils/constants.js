export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
export const AI_URL = process.env.REACT_APP_AI_URL || 'http://localhost:5050';

// Change the shop's public details here. Every page reads them from this one place.
export const STORE = {
  name: 'Blush by Arooj',
  email: 'blushby@artdevelopers.site',
  phone: '+92 300 123 4567',
  address: '123 Main Street, Gulberg, Lahore',
  hours: 'Monday to Friday, 9 am to 6 pm. Saturday, 10 am to 4 pm.',
  deliveryTime: '3 to 5 working days',
  returnDays: 7,
};

// These lists match the values the backend's Product model accepts
export const CATEGORIES = [
  'Face Care', 'Body Care', 'Hair Care', 'Skin Care', 'Sun Care',
  'Makeup', 'Fragrance', "Men's Grooming", 'Bath & Shower', 'Gift Sets',
];

export const SUB_CATEGORIES = [
  'Moisturizers', 'Cleansers', 'Serums', 'Toners', 'Face Masks', 'Exfoliators', 'Eye Care',
  'Lip Care', 'Sunscreen', 'Anti-Aging', 'Acne Treatment', 'Brightening', 'Body Lotion',
  'Body Wash', 'Hand Cream', 'Foot Care', 'Shampoo', 'Conditioner', 'Hair Mask', 'Hair Oil',
  'Styling Products',
];

export const SKIN_TYPES = [
  { value: 'Dry', feels: 'Feels tight after washing' },
  { value: 'Oily', feels: 'Shiny all over by midday' },
  { value: 'Combination', feels: 'Shiny on forehead and nose only' },
  { value: 'Sensitive', feels: 'Stings or turns red easily' },
  { value: 'Normal', feels: 'Comfortable most of the time' },
];

export const PROVINCES = [
  'Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan',
  'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Kashmir',
];

export const CITIES = [
  'Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta',
  'Sialkot', 'Gujranwala', 'Hyderabad', 'Bahawalpur', 'Sargodha', 'Sukkur', 'Abbottabad', 'Mardan',
];

export const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

export const SORTS = [
  { value: 'popular', label: 'Most popular' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating-desc', label: 'Highest rated' },
];
