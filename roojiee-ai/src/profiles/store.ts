import path from 'node:path';
import type { Env } from '../config/env';
import type { Profile } from '../config/profile';
import { MongoAdapter } from '../linker/adapters/mongo';
import { RestAdapter } from '../linker/adapters/rest';

const TENANT = 'blush-by-arooj';

/** The real shop. Reads its MongoDB directly, and changes orders only through the shop's own API. */
export function storeProfile(env: Pick<Env, 'MONGODB_URI' | 'MONGO_MODELS_DIR' | 'STORE_API_URL'>): Profile {
  const models = path.resolve(__dirname, '../..', env.MONGO_MODELS_DIR ?? '../backend/models');
  const database = new MongoAdapter(env.MONGODB_URI, models);
  return {
    name: 'store', assistant: 'Roojiee AI', business: 'Blush by Arooj', timeZone: 'Asia/Karachi', guestTenant: TENANT,
    role: 'the friendly skincare assistant of Blush by Arooj, an online skincare shop in Pakistan.',
    facts: [
      'A routine has five steps, always in this order: 1 cleanse (Cleansers), 2 tone (Toners), 3 treat (Serums, Acne Treatment, Anti-Aging, Brightening, Eye Care, Face Masks, Exfoliators), 4 moisturise (Moisturizers), 5 protect (Sunscreen, mornings only).',
      'Skin types, an hour after washing: tight means dry, shiny all over means oily, shiny on the forehead and nose only means combination, stinging or redness means sensitive, comfortable means normal.',
      'A product whose skinType includes "All" suits everyone.',
      'Delivery takes 3 to 5 working days anywhere in Pakistan. It costs Rs 200, or nothing when the items come to Rs 2,500 or more.',
      'Cash on delivery is always offered. Checkout also shows card payment when it is switched on. JazzCash and EasyPaisa are not offered.',
      'An order can be cancelled until it ships. Unopened products can be returned within 7 days. Faulty or wrong items can always be reported.',
      'You cannot place an order or change a cart. Tell people to open the product and press "Add".',
      'Try a new product on the inner arm and wait a day. You are not a doctor: for a skin condition, a reaction or pregnancy, tell people to ask a doctor or pharmacist.',
      'The phone number, email and opening hours are on the Contact page.',
    ],
    synonyms: {
      product: ['cleanser', 'face wash', 'toner', 'serum', 'sunscreen', 'spf', 'moisturiser', 'moisturizer', 'cream', 'lotion', 'shampoo', 'conditioner', 'mask', 'oil', 'balm', 'gift', 'routine', 'skin', 'acne', 'price', 'stock', 'recommend', 'suggest'],
      order: ['parcel', 'package', 'delivery', 'tracking', 'track', 'bought', 'purchase', 'آرڈر', 'پارسل'],
    },
    backends: [
      {
        name: 'store-db', adapter: database,
        policy: {
          singleTenant: TENANT, readOnly: true,
          entities: {
            products: {
              public: true,
              expose: ['title', 'description', 'price', 'originalPrice', 'image', 'category', 'subCategory', 'brand', 'skinType', 'ingredients', 'benefits', 'howToUse', 'countInStock', 'rating', 'numReviews', 'isBestSeller', 'volume'],
              notes: 'Prices are in Pakistani rupees. countInStock 0 means sold out. To find one kind, use subCategory.',
            },
            orders: {
              owner: 'user',
              // Names, phone numbers, addresses and payment details never leave for the language model
              expose: ['orderItems.name', 'orderItems.qty', 'orderItems.price', 'paymentMethod', 'shippingPrice', 'totalPrice', 'isPaid', 'orderStatus', 'statusHistory', 'trackingNumber', 'createdAt', 'deliveredAt'],
              notes: 'People know an order by its number: the last 8 characters of _id in capitals. Say that number, not the whole _id. List the orders first when you need an _id.',
            },
            users: { skip: true },
            messages: { skip: true },
          },
        },
      },
      {
        // Cancelling also returns stock, refunds cards and sends the email, so the shop's own code must do it
        name: 'store-api', adapter: new RestAdapter({ baseUrl: env.STORE_API_URL, spec: '/api/openapi.json', unwrap: 'data' }),
        policy: { singleTenant: TENANT, entities: { orders: { owner: 'user', only: ['cancel'], expose: ['orderStatus', 'totalPrice', 'createdAt'] } } },
      },
    ],
    // The shop's token holds only the account ID. The role is read from the account each time, so removing an admin works at once.
    identify: async (claims) => {
      const account = typeof claims.id === 'string' ? await database.account('users', claims.id, ['isAdmin']) : null;
      return account && { userId: String(account._id), tenantId: TENANT, role: account.isAdmin === true ? 'admin' : 'user' };
    },
    label: (entity, r) => (entity === 'order' ? `order ${String(r._id).slice(-8).toUpperCase()}` : undefined),
  };
}
