// Each row pairs a practical action with a different pitfall in the same theme.
const tips = {
  Sun: [
    ["Pick one priority", "Chasing approval"],
    ["Share a small win", "Taking all the credit"],
    ["Start your own project", "Other people’s deadlines"],
    ["Pitch one idea", "Comparing your progress"],
    ["Show a rough draft", "Waiting for praise"],
    ["Name what you want", "Agreeing out of habit"],
    ["Make time for a hobby", "Turning fun into work"],
    ["Finish one loose end", "Polishing tiny details"],
  ],
  Moon: [
    ["Eat away from your desk", "Skipping breaks"],
    ["Take a quiet walk", "Checking every alert"],
    ["Write down one worry", "Replaying old chats"],
    ["Call someone familiar", "Taking silence personally"],
    ["Plan a quiet evening", "Guilt about resting"],
    ["Get a little daylight", "Late-night scrolling"],
    ["Name the feeling", "Reacting on impulse"],
    ["Leave lunch unbooked", "Taking on someone else’s worry"],
  ],
  Mercury: [
    ["Confirm the meeting time", "Vague replies"],
    ["Ask one clear question", "Reading into emojis"],
    ["Send a short update", "Hiding the main point"],
    ["Check the meeting link", "Using an old invite"],
    ["Read the draft aloud", "An unintended tone"],
    ["Summarize the plan", "Mixed-up dates"],
    ["Write down the next step", "Too many open tabs"],
    ["Try a voice note", "Talking over someone"],
  ],
  Venus: [
    ["Suggest a coffee date", "Saying yes from guilt"],
    ["Give a real compliment", "Fishing for reassurance"],
    ["Suggest a low-key plan", "Spending to fit in"],
    ["Send a thank-you text", "Keeping score"],
    ["Share a favorite song", "Expecting instant replies"],
    ["Ask what they’d enjoy", "Deciding for both of you"],
    ["Invite a friend over", "Overspending to impress"],
    ["Say what feels fair", "Quiet resentment"],
  ],
  Mars: [
    ["Start a ten-minute task", "Rushing the last step"],
    ["Stretch between calls", "Working through fatigue"],
    ["Tackle the tricky part", "Splitting your attention"],
    ["Work at your own pace", "Racing to finish first"],
    ["Clear your workspace", "Starting five jobs at once"],
    ["Ask for a decision", "An impatient follow-up"],
    ["Start five minutes early", "Skipping the final check"],
    ["Break a task in two", "Unrealistic time estimates"],
  ],
  Jupiter: [
    ["Try a short tutorial", "Buying unused courses"],
    ["Ask how someone started", "Comparing your starting point"],
    ["Compare two options", "Overlooking the cost"],
    ["Explore a new place", "Packing the day too full"],
    ["Test a small idea", "Promising quick results"],
    ["Read a different view", "Jumping to conclusions"],
    ["List the upside", "Ignoring the time it takes"],
    ["Try a free sample", "Committing too soon"],
  ],
  Saturn: [
    ["Block a focus hour", "Back-to-back calls"],
    ["Set a reminder", "Missing a deadline"],
    ["Set a stopping time", "One more late task"],
    ["Move a flexible deadline", "Double bookings"],
    ["Check tomorrow’s calendar", "Plans that overlap"],
    ["Delegate one step", "Taking on extra work"],
    ["Leave a ten-minute gap", "No time between plans"],
    ["Clarify who owns a task", "Unspoken expectations"],
  ],
};

export function dailyTips(info, date) {
  // Use the local calendar day so DST and refreshes cannot change the picks.
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const bodies = Object.keys(tips);
  const lead = info.hits.find(h => h.description === info.lead);
  // Keep the three pairs within one theme instead of mixing unrelated transits.
  const groups = {
    Sun: ["Sun", "Mars", "Saturn"],
    Moon: ["Moon", "Venus", "Mercury"],
    Venus: ["Venus", "Mercury", "Moon"],
    Mercury: ["Mercury", "Moon", "Venus"],
    Mars: ["Mars", "Saturn", "Sun"],
    Jupiter: ["Jupiter", "Sun", "Mars"],
    Saturn: ["Saturn", "Mars", "Sun"],
  };
  const themes = groups[lead?.body] || groups.Moon;
  const picks = themes.map(body => {
    const pool = tips[body];
    return pool[(day + bodies.indexOf(body) * 3) % pool.length];
  });
  return { yes: picks.map(pair => pair[0]), no: picks.map(pair => pair[1]) };
}
