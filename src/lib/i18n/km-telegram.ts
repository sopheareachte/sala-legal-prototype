// Khmer interface text for the telegram screens, keyed by the exact English text passed to t().
export const KM_TELEGRAM: Record<string, string> = {
  // Page and status line
  "Telegram reminders": "ការរំលឹកតាម Telegram",
  "Messages to lawyers and clients before hearings, deadlines, meetings and signings, and to clients about unpaid invoices.":
    "សារផ្ញើទៅមេធាវី និងអតិថិជន មុនសវនាការ ថ្ងៃផុតកំណត់ កិច្ចប្រជុំ និងការចុះហត្ថលេខា ព្រមទាំងផ្ញើទៅអតិថិជនអំពីវិក្កយបត្រដែលមិនទាន់បង់។",
  "No bot set up": "មិនទាន់មាន bot",
  On: "បើក",
  Off: "បិទ",
  "Simulated in this prototype: nothing leaves this browser.": "ជាការសាកល្បងក្នុងគំរូនេះ៖ គ្មានអ្វីចេញពីកម្មវិធីរុករកនេះទេ។",
  "Change settings": "ប្ដូរការកំណត់",
  "Telegram reminders are turned off. Nothing new is planned or sent until a partner turns them on in Firm settings.":
    "ការរំលឹកតាម Telegram ត្រូវបានបិទ។ គ្មានការរំលឹកថ្មីត្រូវបានរៀបចំ ឬផ្ញើទេ រហូតដល់ដៃគូបើកវាវិញនៅក្នុងការកំណត់។",

  // Tabs and filters
  Upcoming: "នឹងមកដល់",
  Sent: "បានផ្ញើ",
  Problems: "បញ្ហា",
  Kind: "ប្រភេទ",
  "All kinds": "គ្រប់ប្រភេទ",
  "Who it goes to": "អ្នកទទួល",
  "To everyone": "ទៅគ្រប់គ្នា",
  "To clients": "ទៅអតិថិជន",
  "To lawyers": "ទៅមេធាវី",
  Hearing: "សវនាការ",
  Deadline: "ថ្ងៃផុតកំណត់",
  Meeting: "កិច្ចប្រជុំ",
  Signing: "ការចុះហត្ថលេខា",
  Payment: "ការបង់ប្រាក់",
  "Test message": "សារសាកល្បង",

  // Rows
  Client: "អតិថិជន",
  Lawyer: "មេធាវី",
  Cancelled: "បានលុបចោល",
  "Not sent": "មិនបានផ្ញើ",
  "No handle": "គ្មានឈ្មោះ Telegram",
  "No Telegram username or phone": "គ្មានឈ្មោះអ្នកប្រើ Telegram ឬលេខទូរស័ព្ទ",
  "Sent early": "បានផ្ញើមុនពេល",
  "Send now": "ផ្ញើឥឡូវនេះ",
  Cancel: "បោះបង់",
  "Add a Telegram handle": "បន្ថែមឈ្មោះ Telegram",
  Billing: "វិក្កយបត្រ",
  "Preview the message to {name}": "មើលសារជាមុនដែលផ្ញើទៅ {name}",
  "Marked as sent to {name}": "បានកត់ថាបានផ្ញើទៅ {name}",
  "Reminder to {name} cancelled": "ការរំលឹកទៅ {name} ត្រូវបានលុបចោល",
  "What {name} sees": "អ្វីដែល {name} នឹងឃើញ",
  bot: "bot",
  "Firm's bot": "Bot របស់ក្រុមហ៊ុន",

  // Relative times
  Now: "ឥឡូវនេះ",
  Today: "ថ្ងៃនេះ",
  Tomorrow: "ថ្ងៃស្អែក",
  Yesterday: "ម្សិលមិញ",
  "In {n} min": "{n} នាទីទៀត",
  "{n} min ago": "{n} នាទីមុន",
  "In {n} h": "{n} ម៉ោងទៀត",
  "{n} h ago": "{n} ម៉ោងមុន",
  "In {n} days": "{n} ថ្ងៃទៀត",
  "{n} days ago": "{n} ថ្ងៃមុន",

  // Empty states
  "No reminders planned": "មិនទាន់មានការរំលឹកដែលបានរៀបចំ",
  "Reminders are planned from the reminder setting on calendar events (hearings, deadlines, meetings and signings on a case or contract) and from invoices that are past due.":
    "ការរំលឹកត្រូវបានរៀបចំពីការកំណត់រំលឹកលើព្រឹត្តិការណ៍ក្នុងប្រតិទិន (សវនាការ ថ្ងៃផុតកំណត់ កិច្ចប្រជុំ និងការចុះហត្ថលេខាលើសំណុំរឿង ឬកិច្ចសន្យា) និងពីវិក្កយបត្រដែលហួសថ្ងៃកំណត់បង់។",
  "Nothing sent yet": "មិនទាន់បានផ្ញើអ្វីនៅឡើយ",
  "Reminders show here once their time comes, or when you send one early.": "ការរំលឹកនឹងបង្ហាញនៅទីនេះ នៅពេលដល់ម៉ោង ឬនៅពេលអ្នកផ្ញើមុនពេល។",
  "No problems": "គ្មានបញ្ហា",
  "Reminders that could not go out, for example because someone has no Telegram username or phone, show here.":
    "ការរំលឹកដែលមិនអាចផ្ញើបាន ឧទាហរណ៍ ដោយសារអ្នកទទួលគ្មានឈ្មោះអ្នកប្រើ Telegram ឬលេខទូរស័ព្ទ នឹងបង្ហាញនៅទីនេះ។",

  // Own handle
  "Your Telegram username or phone": "ឈ្មោះអ្នកប្រើ Telegram ឬលេខទូរស័ព្ទរបស់អ្នក",
  "Reminders for your hearings, deadlines and meetings go here.": "ការរំលឹកអំពីសវនាការ ថ្ងៃផុតកំណត់ និងកិច្ចប្រជុំរបស់អ្នកនឹងផ្ញើមកទីនេះ។",
  "Without one, your reminders show under Problems.": "បើគ្មាន ការរំលឹករបស់អ្នកនឹងបង្ហាញក្នុងផ្នែកបញ្ហា។",
  Save: "រក្សាទុក",
  Saved: "បានរក្សាទុក",
  "Enter a Telegram username like @sokdara or a phone number": "សូមបញ្ចូលឈ្មោះអ្នកប្រើ Telegram ដូចជា @sokdara ឬលេខទូរស័ព្ទ",
  "Your Telegram is now {handle}": "Telegram របស់អ្នកឥឡូវនេះគឺ {handle}",
  "Your Telegram handle was removed": "ឈ្មោះ Telegram របស់អ្នកត្រូវបានដកចេញ",

  // Firm settings card
  "Send reminders on Telegram": "ផ្ញើការរំលឹកតាម Telegram",
  "When this is off, nothing new is planned or sent.": "ពេលបិទ គ្មានការរំលឹកថ្មីត្រូវបានរៀបចំ ឬផ្ញើទេ។",
  "Telegram reminders turned on": "បានបើកការរំលឹកតាម Telegram",
  "Telegram reminders turned off": "បានបិទការរំលឹកតាម Telegram",
  "The username of the bot the firm created, for example @MekongLawBot.": "ឈ្មោះអ្នកប្រើរបស់ bot ដែលក្រុមហ៊ុនបានបង្កើត ឧទាហរណ៍ @MekongLawBot។",
  "Enter the bot's username": "សូមបញ្ចូលឈ្មោះអ្នកប្រើរបស់ bot",
  "A bot username looks like @YourFirmBot": "ឈ្មោះអ្នកប្រើរបស់ bot មានទម្រង់ដូចជា @YourFirmBot",
  "Bot saved": "បានរក្សាទុក bot",
  "Remind lawyers": "រំលឹកមេធាវី",
  "The lawyers on the case or contract, before hearings, deadlines, meetings and signings.":
    "មេធាវីដែលទទួលបន្ទុកសំណុំរឿង ឬកិច្ចសន្យា មុនសវនាការ ថ្ងៃផុតកំណត់ កិច្ចប្រជុំ និងការចុះហត្ថលេខា។",
  "Remind clients": "រំលឹកអតិថិជន",
  "Before their hearings and contract signings, and about unpaid invoices. Clients don't get internal meetings or deadlines.":
    "មុនសវនាការ និងការចុះហត្ថលេខាលើកិច្ចសន្យារបស់ពួកគេ និងអំពីវិក្កយបត្រដែលមិនទាន់បង់។ អតិថិជនមិនទទួលការរំលឹកអំពីកិច្ចប្រជុំផ្ទៃក្នុង ឬថ្ងៃផុតកំណត់ទេ។",
  "Payment reminders": "ការរំលឹកឱ្យបង់ប្រាក់",
  "First after": "លើកដំបូងក្រោយ",
  "days overdue, then every": "ថ្ងៃហួសកំណត់ បន្ទាប់មករៀងរាល់",
  days: "ថ្ងៃ",
  "Days after the due date": "ចំនួនថ្ងៃក្រោយថ្ងៃកំណត់បង់",
  "Days between payment reminders": "ចំនួនថ្ងៃរវាងការរំលឹកឱ្យបង់ប្រាក់",
  "Enter a number of days from 0 to 90": "សូមបញ្ចូលចំនួនថ្ងៃពី 0 ដល់ 90",
  "Sent at 09:00 while the invoice has a balance. 0 days overdue means on the due date; repeat every 0 days means send once.":
    "ផ្ញើនៅម៉ោង 09:00 ដរាបណាវិក្កយបត្រនៅមានសមតុល្យ។ ហួសកំណត់ 0 ថ្ងៃ មានន័យថាផ្ញើនៅថ្ងៃកំណត់បង់ ហើយរាល់ 0 ថ្ងៃ មានន័យថាផ្ញើតែម្ដង។",
  "How it works in the live product": "របៀបដំណើរការនៅក្នុងកម្មវិធីពិត",
  "The firm creates a bot with Telegram's BotFather and enters its username here. Each client and lawyer opens a chat with the bot once and presses Start, which allows the bot to message them. After that, reminders go out on their own.":
    "ក្រុមហ៊ុនបង្កើត bot តាមរយៈ BotFather របស់ Telegram ហើយបញ្ចូលឈ្មោះអ្នកប្រើរបស់វានៅទីនេះ។ អតិថិជន និងមេធាវីម្នាក់ៗបើកការជជែកជាមួយ bot ម្ដង ហើយចុច Start ដើម្បីអនុញ្ញាតឱ្យ bot ផ្ញើសារមកពួកគេ។ បន្ទាប់មក ការរំលឹកនឹងផ្ញើចេញដោយស្វ័យប្រវត្តិ។",
  "In this prototype nothing leaves the browser: reminders are only marked as sent.": "នៅក្នុងគំរូនេះ គ្មានអ្វីចេញពីកម្មវិធីរុករកទេ៖ ការរំលឹកគ្រាន់តែត្រូវបានកត់ថាបានផ្ញើប៉ុណ្ណោះ។",
  "Send a test message to me": "ផ្ញើសារសាកល្បងមកខ្ញុំ",
  "Add your Telegram username or phone above first.": "សូមបន្ថែមឈ្មោះអ្នកប្រើ Telegram ឬលេខទូរស័ព្ទរបស់អ្នកខាងលើជាមុនសិន។",
  "Test message marked as sent to {handle}": "សារសាកល្បងត្រូវបានកត់ថាបានផ្ញើទៅ {handle}",
  "the firm's bot": "bot របស់ក្រុមហ៊ុន",
  "Open Telegram reminders": "បើកការរំលឹកតាម Telegram",
};
