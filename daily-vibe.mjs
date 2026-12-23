// Each topic has its own chart signals and two sets of seven daily suggestions.
// Keep the wording local so opening Today uses no chat credits or extra AI calls.
const topics = [
  {
    title: "Texting", signals: ["Mercury", "Moon", "Mars"],
    easy: [
      ["Say it first", "Send the message you’ve been drafting in your head."],
      ["Make it specific", "Turn “soon” into a day and a time."],
      ["Pick up the thread", "Ask how that thing they mentioned went."],
      ["Keep it playful", "Send the photo that made you think of them."],
      ["Go direct", "Put the question in the first line."],
      ["Use your voice", "If tone matters, send a short voice note."],
      ["Follow up", "Bring a quiet chat back with a real question."],
    ],
    careful: [
      ["Read it twice", "Check how your last line sounds before sending."],
      ["Keep it simple", "One clear question is easier to answer than three."],
      ["Give it time", "A slow reply leaves a lot open to interpretation."],
      ["Check the plan", "Confirm the meeting spot before heading out."],
      ["Pause the debate", "If the thread gets tense, try a call later."],
      ["Check the tone", "A short reply can mean someone’s busy."],
      ["Save the draft", "Come back to a tricky reply after a break."],
    ],
  },
  {
    title: "Dating", signals: ["Venus", "Mars", "Moon"],
    easy: [
      ["Make a move", "Suggest a place you’d genuinely like to try."],
      ["Get curious", "Ask what their ideal free afternoon looks like."],
      ["Keep it light", "A walk gives you both room to talk."],
      ["Show interest", "Mention something you enjoyed about your last chat."],
      ["Try a twist", "Swap the usual coffee for a bookstore browse."],
      ["Be yourself", "Share the niche thing you’re into lately."],
      ["Leave an opening", "Offer two dates and see which one works."],
    ],
    careful: [
      ["Go at your pace", "You can enjoy a date without deciding what’s next."],
      ["Check the effort", "Notice who follows through on making plans."],
      ["Stay curious", "Ask what they want before filling in the blanks."],
      ["Keep it short", "Pick a first stop you can easily extend."],
      ["Name a preference", "If a plan feels off, suggest one you’d enjoy."],
      ["Take your time", "Sleep on a big relationship decision."],
      ["Trust the pattern", "One awkward pause says little about your chemistry."],
    ],
  },
  {
    title: "Spending", signals: ["Venus", "Jupiter", "Saturn"],
    easy: [
      ["Worth it?", "Think of when you’d actually use it this week."],
      ["Plan a treat", "Pick one thing you’ll enjoy within your budget."],
      ["Compare options", "Check the total with delivery included."],
      ["Think ahead", "Put a price on a plan you’re excited about."],
      ["Choose a favorite", "Which item in your cart would you miss most?"],
      ["Keep it useful", "Look for something that solves a daily annoyance."],
      ["Share the cost", "Agree on a group budget before booking."],
    ],
    careful: [
      ["Give it a day", "Save the item and see if you still want it tomorrow."],
      ["Check the total", "Look at the full cost behind the monthly payment."],
      ["Skip the rush", "Would you still want it without the sale timer?"],
      ["Check what’s due", "Look at the week’s bills before a big purchase."],
      ["Set a limit", "Choose your night-out budget before you leave."],
      ["Look twice", "Check what you already own before ordering another."],
      ["Notice the mood", "Take a breather before shopping out of boredom."],
    ],
  },
  {
    title: "Social battery", signals: ["Moon", "Jupiter", "Venus"],
    easy: [
      ["Open invite", "Bring a friend along on a familiar errand."],
      ["Reach out", "Call someone you usually only text."],
      ["Mix it up", "Try a group activity built around a shared interest."],
      ["Make room", "Invite someone new into the conversation."],
      ["Keep it casual", "Suggest a quick catch-up over lunch."],
      ["Reconnect", "Check in with someone you haven’t seen in a while."],
      ["Share the fun", "Ask a friend to pick the next hangout."],
    ],
    careful: [
      ["Smaller circle", "One good conversation might be plenty today."],
      ["Leave a gap", "Give yourself quiet time between plans."],
      ["Know your limit", "Decide when you want to head home."],
      ["Take it offline", "Mute a busy group chat for an hour."],
      ["Keep it easy", "Choose a nearby spot if the commute feels like a lot."],
      ["Check your energy", "See how you feel before adding a second outing."],
      ["Clear a little space", "Protect a pocket of time with no plans."],
    ],
  },
  {
    title: "Work focus", signals: ["Saturn", "Mercury", "Sun"],
    easy: [
      ["Deep work", "Give the hardest part your first quiet half hour."],
      ["Show the draft", "Ask for feedback on one specific detail."],
      ["Make a start", "Write the rough version while the idea is fresh."],
      ["Take the lead", "Suggest a next step that someone can act on."],
      ["Build momentum", "Finish one small piece of a bigger project."],
      ["Zoom out", "Check which task moves the project forward most."],
      ["Close the loop", "Send the update that lets someone else get started."],
    ],
    careful: [
      ["One thing at a time", "Close the tabs you won’t need for the next task."],
      ["Clarify the ask", "Check what a finished result should look like."],
      ["Leave a buffer", "Set aside ten minutes to review before sharing."],
      ["Narrow the list", "Choose what can wait until tomorrow."],
      ["Protect your time", "Check your calendar before promising a deadline."],
      ["Cut the noise", "Batch small replies into one short session."],
      ["Reset the task", "If you’re stuck, write down the next tiny step."],
    ],
  },
  {
    title: "Wind down", signals: ["Moon", "Neptune", "Saturn"],
    easy: [
      ["Slow evening", "Give yourself a few songs’ worth of quiet."],
      ["Easy reset", "Step outside for a few minutes after dinner."],
      ["Get cozy", "Make space for an old favorite book or show."],
      ["Switch gears", "Change out of work clothes when the day wraps up."],
      ["Quiet finish", "Try a screen-free stretch before bed."],
      ["Take it slow", "Leave the last part of the evening unplanned."],
      ["Set the mood", "Dim the lights and put on something mellow."],
    ],
    careful: [
      ["Park the thoughts", "Jot down tomorrow’s tasks before settling in."],
      ["Draw a line", "Pick a time to stop checking work messages."],
      ["Ease into rest", "Give yourself a gap between chores and bed."],
      ["Quiet the phone", "Silence nonessential alerts for the evening."],
      ["Keep it familiar", "A simple routine might feel easier than a new one."],
      ["Call it a day", "Leave one nonurgent chore for tomorrow."],
      ["Pause the scroll", "Turn off autoplay before starting a show."],
    ],
  },
];

export function dailyVibes(info, date) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return topics.map(({title, signals, easy, careful}, index) => {
    const weights = [1, 0.6, 0.35];
    let balance = 0;
    for (const hit of info.hits) {
      const rank = signals.findIndex(b => b === hit.body || b === hit.target);
      if (rank !== -1) balance += hit.weight * weights[rank];
    }
    if (title === "Texting" && info.retro) balance -= 0.4;
    const choices = balance < 0 ? careful : easy;
    const [headline, suggestion] = choices[((day + index * 3) % 7 + 7) % 7];
    return {title, headline, suggestion};
  });
}
