'use strict';

// Fictional interviews from a pottery studio. IDs repeat when the same member follows up.
function sampleStudio() {
  const ideas = [
    ['wait', 'Text the waitlist', 3, 2, 'Share of late cancellations filled before class starts'],
    ['move', 'Let members reschedule', 3, 5, 'Share of booking changes completed without staff help'],
    ['stock', 'Show clay availability', 2, 2, 'Trips to the studio that end without the clay a member needs'],
    ['ready', 'Send pickup reminders', 2, 3, 'Median days between firing and pickup'],
    ['split', 'Split class payments', 2, 4, 'Share of group bookings paid by more than one person']
  ].map(([id, title, impact, days, measure]) => ({ id, title, impact, days, measure }));

  const notes = [
    ['wait', 'P01', 'Interview', 'I was on the waitlist. A seat opened an hour before class and nobody told me.'],
    ['wait', 'P02', 'Support', 'Could you text me when a spot opens in a full workshop?'],
    ['wait', 'P03', 'Survey', 'The class was full online, but two wheels stood empty after cancellations.'],
    ['wait', 'P04', 'Interview', 'I check the waitlist every morning. A text about a free seat would save me the trip.'],
    ['wait', 'P01', 'Support', 'Another cancellation today. I found the empty seat too late.'],
    ['move', 'P05', 'Survey', 'I need to move my booking to Friday without calling the front desk.'],
    ['move', 'P06', 'Support', 'Can I reschedule my class online? The phone goes straight to voicemail.'],
    ['move', 'P07', 'Interview', 'Let me change my session from Saturday to Sunday without losing the deposit.'],
    ['move', 'P08', 'Support', 'I booked the wrong date. Please move my booking to next week.'],
    ['move', 'P09', 'Survey', 'My shifts change. I want to swap dates from my phone.'],
    ['move', 'P10', 'Interview', 'I have to email the desk every time I need to reschedule.'],
    ['move', 'P06', 'Support', 'Still waiting for a reply about changing the date of my class.'],
    ['stock', 'P03', 'Interview', 'I came for porcelain and it was out of stock. Show me what clay is left.'],
    ['stock', 'P11', 'Survey', 'How much stoneware is available in the studio today?'],
    ['stock', 'P12', 'Support', 'Can I check the clay supply before I take the bus?'],
    ['ready', 'P02', 'Survey', 'Please remind me when my mugs are ready for pickup.'],
    ['ready', 'P05', 'Interview', 'I forgot to collect my bowl after the firing and it sat on the shelf for weeks.'],
    ['ready', 'P13', 'Support', 'Are my pots ready to collect from the studio yet?'],
    ['ready', 'P14', 'Survey', 'A pickup reminder when the kiln is unloaded would help.'],
    ['split', 'P10', 'Support', 'We want to split the workshop fee between three cards.'],
    ['split', 'P15', 'Interview', 'I had to pay for the group. Each friend should be able to pay their own share.'],
    ['split', 'P16', 'Survey', 'Separate payments for a group booking would be useful.'],
    [null, 'P17', 'Support', 'Please text me if a seat opens on the waitlist.'],
    [null, 'P18', 'Interview', 'A text would be nice when my pots are ready to collect.'],
    [null, 'P19', 'Survey', 'The stools at the back wobble. Could we replace them?']
  ].map(([idea, person, source, text], i) => ({ id: i + 1, idea, person, source, text }));
  return { name: 'Kiln Club', ideas, notes, decisions: [] };
}

// Separate from the editable workspace. null means none of the five ideas fits.
const cases = [
  ['wait', 'Could I get a text if the waitlist moves and a seat opens?'],
  ['wait', 'Those empty wheels could go to people who missed the signup.'],
  ['wait', 'Please let me know if somebody drops out.'],
  ['move', 'I need to reschedule my workshop without a phone call.'],
  ['move', 'Could I swap dates to the Saturday session?'],
  ['move', 'The desk said to cancel and start over. I just want a later time.'],
  ['stock', 'Is there any porcelain left in stock?'],
  ['stock', 'I need to know if the studio has stoneware before I leave home.'],
  ['stock', 'Can I see how many bags are on hand?'],
  ['ready', 'A reminder to collect my mugs after the firing would help.'],
  ['ready', 'Please text me when my glazed pieces can come home.'],
  ['ready', 'Is my bowl ready for pickup this week?'],
  ['split', 'Can we split the fee across two cards?'],
  ['split', 'Could each member of our group pay separately?'],
  ['split', 'I would rather not front the whole booking for my friends.'],
  [null, 'I need a receipt for the workshop fee, not a refund.'],
  [null, 'Can we get softer seats near the windows?'],
  [null, 'The kiln room needs better ventilation.']
].map(([expected, text]) => ({ expected, text }));

if (typeof module !== 'undefined') module.exports = { sampleStudio, cases };
