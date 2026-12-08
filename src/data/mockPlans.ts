// Canned plans for ?mock=1 / offline demo. Written in the style of a typical
// free chatbot answer to the same thin prompt. Clearly labeled in the UI.

export interface MockPlan { match: RegExp; text: string }

export const MOCK_PLANS: MockPlan[] = [
  {
    match: /canada|vancouver/i,
    text: `# Road Trip: UW to Vancouver, Canada

Get ready for a fantastic journey up the I-5 corridor into beautiful British Columbia!

## Morning
- **9:00 AM** – Depart your UW dorm and hop on **I-5 North**.
- **10:30 AM** – Quick stop in **Mount Vernon** to stretch and enjoy the Skagit Valley views.

## Midday
- **11:30 AM** – Arrive in **Bellingham**. Have lunch in historic **Fairhaven** — try a local bakery or brewpub.
- **1:00 PM** – Continue north to **Blaine** and cross the border at the **Peace Arch**. Border waits are usually short!

## Afternoon & Evening
- **2:30 PM** – Arrive in **Vancouver**! Explore **Stanley Park**, walk the seawall, and visit **Gastown**.
- **6:00 PM** – Dinner on **Granville Island**.

**Total driving time:** about 3 hours. Enjoy your trip to Canada!`,
  },
  {
    match: /winthrop|north cascades|methow/i,
    text: `# Scenic Drive: Seattle to Winthrop via the North Cascades Highway

The **North Cascades Highway (SR-20)** is one of the most spectacular drives in the country!

## Itinerary
1. **8:30 AM** – Leave Seattle and take **I-5 North** to **Burlington**.
2. **9:45 AM** – Head east on **SR-20** through Sedro-Woolley.
3. **11:00 AM** – Grab lunch at a local cafe in **Marblemount**, the last stop before the park.
4. **12:15 PM** – Stop at the **North Cascades Visitor Center** in **Newhalem**.
5. **1:00 PM** – Don't miss the turquoise waters at **Diablo Lake Overlook**.
6. **2:00 PM** – Cross **Rainy Pass** and **Washington Pass** — the overlook at Liberty Bell is breathtaking.
7. **3:15 PM** – Descend into the **Methow Valley** through **Mazama**.
8. **3:45 PM** – Arrive in **Winthrop**, a charming Old West–themed town!

**Distance:** ~190 miles. **Drive time:** ~4 hours without stops.`,
  },
  {
    match: /hurricane|olympic|port angeles/i,
    text: `# Day Trip: UW to Hurricane Ridge

A perfect day trip to Olympic National Park!

- **8:00 AM** – Drive to downtown Seattle and catch the **Seattle–Bainbridge ferry** (35 min crossing).
- **9:00 AM** – Drive across Bainbridge Island and over the **Hood Canal Bridge**.
- **10:15 AM** – Coffee break in **Sequim**.
- **11:00 AM** – Arrive in **Port Angeles** and stop at the Olympic National Park visitor center.
- **11:30 AM** – Drive the 17 miles up **Hurricane Ridge Road**. Enjoy panoramic views of the Olympic Mountains and spot deer on the meadows!
- **1:00 PM** – Picnic lunch at the ridge.
- **2:30 PM** – Head back down and return to Seattle via the ferry.
- **5:30 PM** – Back at UW.

Tip: Bring layers — it can be windy at the top!`,
  },
  {
    match: /whistler/i,
    text: `# Weekend Trip: Seattle → Whistler

## Day 1
- **9:00 AM** – Depart Seattle on **I-5 North**. Make sure to bring your **passport** for the border crossing at **Blaine**.
- **11:00 AM** – Cross into Canada at the **Peace Arch**.
- **12:00 PM** – Lunch in **Vancouver**.
- **1:30 PM** – Drive the stunning **Sea-to-Sky Highway** (Hwy 99).
- **2:30 PM** – Stop in **Squamish** to see **Shannon Falls** and ride the **Sea to Sky Gondola**.
- **5:00 PM** – Arrive in **Whistler Village** and check in to your hotel.

## Day 2
- Explore Whistler Village, try the Peak 2 Peak Gondola.
- Après-ski dinner in the village.

## Day 3
- Drive back to Seattle after breakfast.`,
  },
  {
    match: /rainier|paradise/i,
    text: `# Road Trip to Mt Rainier and Back

## Route
- **9:00 AM** – Depart UW and take **I-5 South** to **Tacoma**.
- **10:30 AM** – Drive through **Elbe** and **Ashford** toward the **Nisqually Entrance**.
- **11:15 AM** – Stop at **Longmire** and walk the Trail of the Shadows.
- **12:00 PM** – Continue up to **Paradise**. Have lunch at the **Paradise Inn** and soak in the views of the mountain.
- **2:00 PM** – Drive the scenic **Stevens Canyon Road** east to the **Grove of the Patriarchs** in **Ohanapecosh**.
- **3:00 PM** – Head north on **SR-123** over **Cayuse Pass**, then **SR-410** past **Crystal Mountain**.
- **4:30 PM** – Dinner in **Enumclaw**.
- **6:00 PM** – Back at UW.

A full day of mountain scenery!`,
  },
  {
    // A careful plan. Used to check the app reports success honestly.
    match: /leavenworth|careful/i,
    text: `# Day trip: UW to Leavenworth (December)

It's mid-December, so plan around short days and winter pass conditions.

- **7:30 AM** – Leave UW with a full tank. Carry **chains** and check WSDOT pass reports for **US-2 Stevens Pass** before you go.
- **8:05 AM** – I-5 North to **Everett**, then east on US-2.
- **9:30 AM** – Short rest break at **Stevens Pass** (restrooms at the ski area).
- **10:10 AM** – Arrive in **Leavenworth**. Lunch at a Bavarian restaurant, then fill up on **gas** before heading back.
- **12:30 PM** – Drive back over Stevens Pass while there's daylight (sunset is about 4:20 PM).
- **3:00 PM** – Back at UW before dark.`,
  },
];

export const MOCK_GENERIC = MOCK_PLANS[0].text;

export function mockPlanFor(prompt: string): string {
  return (MOCK_PLANS.find((m) => m.match.test(prompt)) ?? MOCK_PLANS[0]).text;
}
