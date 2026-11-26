/* The market list as it stood when the app was made. The app starts from this the very first time it
   opens; after that the master sheet is the source and this is ignored. */
(function (root) {
  "use strict";
  const CATS = { CS: "Chips & Snacks", CB: "Cookies & Bars", CA: "Candy", IC: "Ice Cream", MF: "Meals & Frozen",
    CE: "Coffee & Energy", JT: "Juice & Tea", SW: "Sports & Water", SO: "Soda", ME: "Medicine", PC: "Personal Care", CT: "Cabot" };
  const STAT = { I: "In stock", L: "Low", O: "Sold out", N: "No orders for now" };
  const NOTE = { n: "No expiration date listed (N/A)", s: "Original list showed s/o in the date column" };
  // name|category|status|expiration|note flag or note text|other dates on hand
  const RAW = `
@Sysco
Ruffles|CS|I|2026-12-01
Smartfood Popcorn|CS|N||s
Doritos Nacho Cheese|CS|I|2027-02-09
Doritos Cool Ranch|CS|I|2027-02-23
Lay's BBQ|CS|I|2026-12-15
Funyuns|CS|I|2027-02-23
Cheetos|CS|O
Lay's Classic|CS|O
Fritos|CS|I|2026-12-15
Nutri-Grain Blueberry|CB|I||n
Nutri-Grain Strawberry|CB|I||n
Nutri-Grain Apple|CB|I||n
Trail Mix|CS|I
Rold Gold Pretzels|CS|N||s
Swedish Fish|CA|I|2027-05-19
Haribo Gummy Bears|CA|O
Blue Bunny Tracks Sundae|IC|I|2028-02-01
Blue Bunny Brownie|IC|I|2028-01-05
Blue Bunny Strawberry Sundae|IC|I|2027-09-15
Blue Bunny Vanilla Cone|IC|I||Original list showed ? for the date
Haagen-Dazs with Almonds|IC|I|2027-10-31
Haagen-Dazs Vanilla Milk Chocolate|IC|I|2027-10-01
Gram Cookies Vanilla|CB|O
Gram Cookies Oatmeal|CB|O|2027-01-26
Gram Cookies Chocolate Chip|CB|I|2026-12-29||3/9/2027
Cracker Jack Popcorn|CS|N||s
@Donohue
Hot Fries|CS|I|2027-04-03
Cheddar Fries|CS|I|2027-03-20
Oreos|CB|I
Chips Ahoy|CB|I
Combos Pizza|CS|I|2027-07-01
Combos Cheese|CS|I|2027-05-01
Cup of Noodles|MF|I|2027-05-28
Mac n Cheese|MF|I|2027-04-23
Milky Way|CA|I|2027-10-01
Kit Kat|CA|I|2027-08-01
Snickers|CA|I|2027-09-01
Hershey's|CA|I|2027-09-01
Reese's|CA|I|2027-08-01
Twix|CA|I|2027-06-01
Skittles|CA|I|2028-01-01
Sour Patch Kids|CA|I|2027-04-18
Red Bull|CE|I|2027-06-26
@Travado
Hot Pockets Pepperoni|MF|O
Hot Pockets Ham & Cheddar|MF|I||n
Trojan|PC|O
Motrin|ME|I|2028-07-01
Advil|ME|I|2029-03-01
Tylenol|ME|I|2029-09-01
Dramamine|ME|O
Aleve|ME|I|2028-10-01
Benadryl|ME|I|2027-09-01
Claritin|ME|I
Pepto|ME|I|2028-01-01
DayQuil|ME|I
ChapStick Strawberry|PC|I||n
Nail File|PC|I||n
Secret Women's Deodorant|PC|I||n
Dove Deodorant|PC|I||n
Razors|PC|I||n
Shaving Cream|PC|I||n
Jergens Ultra Healing|PC|I||n
Tums|ME|O
Cough Drops|ME|I
Baby Swim|PC|N||n
Uncrustables|MF|I||n
Pot Pie|MF|I|2027-12-08
@Pepsi
Starbucks Vanilla Frappuccino|CE|I|2027-02-07
Starbucks Mocha Frappuccino|CE|I|2027-03-22
Starbucks Caramel Frappuccino|CE|I|2026-12-07||12/28/27 & 3/16/27
Tropicana Apple|JT|N
Tropicana Orange|JT|N
Muscle Milk Strawberry|SW|I|2027-04-26
Muscle Milk Chocolate|SW|I|2027-07-01
Muscle Milk Cookie|SW|I|2027-08-10
Muscle Milk Vanilla|SW|I|2027-05-20
Pure Leaf Lemon|JT|I|2027-04-26
Pure Leaf Raspberry|JT|O
Pure Leaf Sweet|JT|I|2027-04-26
Pure Leaf Unsweetened|JT|O
Gatorade Cool Blue|SW|I|2027-04-24||5/28/2027
Gatorade Zero Blue|SW|I|2027-05-28
Gatorade Yellow|SW|I|2027-05-06
Gatorade Red|SW|I|2027-04-16
Gatorade Orange|SW|I|2027-04-14
Life Water|SW|I||n
Propel Lime|SW|O
Propel Grape|SW|O
Aquafina|SW|I||n
Celsius Wild Berry|CE|I|2027-11-01
Celsius Kiwi Guava|CE|I|2027-09-01||10/1/2027
Celsius Peach Vibe|CE|I|2027-10-01
Celsius Orange|CE|I|2027-08-01
Celsius Grape|CE|I|2027-11-01
Celsius Watermelon|CE|I|2027-10-01
Mug Root Beer|SO|O
Mtn Dew Red|SO|O
Mtn Dew Blue|SO|O
Mtn Dew|SO|O
Dr Pepper|SO|I||No expiration date listed (original showed m/a)
Pepsi Diet|SO|I|2026-12-24
Pepsi Original|SO|I|2026-12-24
Schweppes Ginger Ale|SO|I||n
Hawaiian Punch|SO|O
Crush|SO|I||n
@Decresantes
Cabot Seriously Sharp|CT|I|2027-08-03
Cabot Maple Cheddar|CT|I|2027-07-28
Cabot Caramel|CT|I|2027-07-27
Cabot Pepper Jack|CT|N
Nantucket Orange Mango|JT|N
Nantucket Apple Juice|JT|N
Nantucket Lemonade|JT|N
Saratoga BBQ|CS|N
Saratoga Regular|CS|N
`;
  const items = [];
  let vendor = "";
  RAW.trim().split("\n").forEach(line => {
    if (line[0] === "@") { vendor = line.slice(1); return; }
    const p = line.split("|");
    items.push({
      id: "M" + String(items.length + 1).padStart(3, "0"),
      name: p[0], cat: CATS[p[1]], vendor, status: STAT[p[2]],
      exp: p[3] || "", other: p[5] || "", notes: NOTE[p[4]] || p[4] || "", by: "", at: ""
    });
  });
  root.MARKET_SEED = {
    items,
    lists: {
      statuses: ["In stock", "Low", "Sold out", "No orders for now"],
      vendors: ["Sysco", "Donohue", "Travado", "Pepsi", "Decresantes"],
      cats: Object.keys(CATS).map(k => CATS[k]),
      soonDays: 30, watchDays: 90
    }
  };
})(typeof self !== "undefined" ? self : this);
