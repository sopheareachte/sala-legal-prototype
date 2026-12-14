// Khmer interface text for this area, keyed by the exact English text passed to t().
// The document checklist on cases and contracts, and its line on the dashboard.
export const KM_CHECKLIST: Record<string, string> = {
  /* ---------- Card ---------- */
  "Documents needed": "ឯកសារដែលត្រូវការ",
  "{received} of {total} received": "បានទទួល {received} ក្នុងចំណោម {total}",
  "Papers this matter needs from the client and others": "ឯកសារដែលត្រូវការពីអតិថិជន និងភាគីផ្សេងទៀត",
  "1 request is late": "សំណើ 1 ហួសកាលកំណត់",
  "{n} requests are late": "សំណើ {n} ហួសកាលកំណត់",
  "No document checklist yet": "មិនទាន់មានបញ្ជីឯកសារត្រូវការនៅឡើយទេ",
  "List the papers this matter needs, like ID cards, land titles or the family book, and tick them off as they come in.":
    "រៀបបញ្ជីឯកសារដែលត្រូវការ ដូចជាអត្តសញ្ញាណប័ណ្ណ ប្លង់កម្មសិទ្ធិ ឬសៀវភៅគ្រួសារ ហើយធីកវានៅពេលទទួលបាន។",
  "Add the {n} usual documents for {type}": "បន្ថែមឯកសារ {n} ដែលតែងត្រូវការសម្រាប់ប្រភេទ «{type}»",
  "Choose from the list": "ជ្រើសពីបញ្ជី",
  "Add your own item": "បន្ថែមឯកសារថ្មី",
  "Send list to client": "ផ្ញើបញ្ជីទៅអតិថិជន",
  "Add from list": "បន្ថែមពីបញ្ជី",
  "Add item": "បន្ថែមឯកសារ",
  "1 document added to the checklist": "បានបន្ថែមឯកសារ 1 ទៅក្នុងបញ្ជី",
  "{n} documents added to the checklist": "បានបន្ថែមឯកសារ {n} ទៅក្នុងបញ្ជី",

  /* ---------- Statuses, source and form ---------- */
  Needed: "ត្រូវការ",
  Requested: "បានស្នើសុំ",
  Received: "បានទទួល",
  "Not needed": "មិនត្រូវការ",
  "From the client": "ពីអតិថិជន",
  "From the other side": "ពីភាគីម្ខាងទៀត",
  "From an authority": "ពីអាជ្ញាធរ",
  "Prepared by the firm": "ក្រុមហ៊ុនមេធាវីរៀបចំ",
  Original: "ច្បាប់ដើម",
  "Certified copy": "ច្បាប់ចម្លងមានបញ្ជាក់",
  Photocopy: "ច្បាប់ថតចម្លង",

  /* ---------- Rows ---------- */
  "Due {date}": "កំណត់ត្រឹម {date}",
  "Asked today": "បានស្នើសុំថ្ងៃនេះ",
  "Asked yesterday": "បានស្នើសុំម្សិលមិញ",
  "Asked {n} days ago": "បានស្នើសុំ {n} ថ្ងៃមុន",
  "first asked {date}": "ស្នើសុំលើកដំបូងថ្ងៃទី {date}",
  "Received {date}": "បានទទួលថ្ងៃទី {date}",
  "Attach the file": "ភ្ជាប់ឯកសារ",
  "Change the file": "ប្ដូរឯកសារ",
  Remind: "រំលឹក",
  "Received, with the file": "បានទទួល ព្រមទាំងភ្ជាប់ឯកសារ",
  "Mark as requested": "កត់ថាបានស្នើសុំ",
  "Remind client": "រំលឹកអតិថិជន",
  "Mark as still needed": "កត់ថានៅត្រូវការ",
  "Mark as not needed": "កត់ថាមិនត្រូវការ",
  "Marked {name} as received": "បានកត់ថាទទួលបាន {name}",
  "Marked as requested": "បានកត់ថាបានស្នើសុំ",
  "Marked as {status}": "បានប្ដូរទៅ «{status}»",
  "{name} removed from the checklist": "បានដក {name} ចេញពីបញ្ជី",

  /* ---------- Send list or reminder ---------- */
  "Send list to {name}": "ផ្ញើបញ្ជីទៅ {name}",
  "Remind {name}": "រំលឹក {name}",
  "the client": "អតិថិជន",
  "The message is in Khmer, then English. Sending marks the ticked documents as requested.":
    "សារជាភាសាខ្មែរ បន្ទាប់មកភាសាអង់គ្លេស។ ពេលផ្ញើ ឯកសារដែលបានធីកនឹងត្រូវកត់ថាបានស្នើសុំ។",
  "This matter has no client linked. Pick the chat or address yourself when the app opens.":
    "សំណុំរឿង ឬកិច្ចសន្យានេះមិនទាន់ភ្ជាប់អតិថិជនទេ។ សូមជ្រើសការសន្ទនា ឬអាសយដ្ឋានដោយខ្លួនឯង នៅពេលកម្មវិធីបើក។",
  "Documents to ask for": "ឯកសារដែលត្រូវស្នើសុំ",
  "Used only when you send by email.": "ប្រើតែពេលផ្ញើតាមអ៊ីមែលប៉ុណ្ណោះ។",
  "Telegram: the message is copied and the chat with @{name} opens. Paste it and press send.":
    "Telegram៖ សារនឹងត្រូវចម្លង ហើយការសន្ទនាជាមួយ @{name} នឹងបើក។ សូមបិទភ្ជាប់ រួចចុចផ្ញើ។",
  "Tick at least one document": "សូមធីកឯកសារយ៉ាងហោចណាស់មួយ",
  "Message copied. Paste it in the chat with @{name} and press send.": "បានចម្លងសារ។ សូមបិទភ្ជាប់ក្នុងការសន្ទនាជាមួយ @{name} រួចចុចផ្ញើ។",
  "1 document marked as requested.": "បានកត់ឯកសារ 1 ថាបានស្នើសុំ។",
  "{n} documents marked as requested.": "បានកត់ឯកសារ {n} ថាបានស្នើសុំ។",

  /* ---------- Add or edit an item ---------- */
  "Edit document": "កែប្រែឯកសារ",
  "A paper this matter needs. The client sees the name in the message you send.":
    "ឯកសារដែលត្រូវការ។ អតិថិជននឹងឃើញឈ្មោះនេះក្នុងសារដែលអ្នកផ្ញើ។",
  "Name in English": "ឈ្មោះជាភាសាអង់គ្លេស",
  "Who provides it": "អ្នកផ្ដល់ឯកសារ",
  Form: "ទម្រង់ឯកសារ",
  "Turn off for papers that help but are not essential.": "បិទសម្រាប់ឯកសារដែលមានប្រយោជន៍ ប៉ុន្តែមិនចាំបាច់។",
  "Enter the document's name": "សូមបញ្ចូលឈ្មោះឯកសារ",
  "Document added to the checklist": "បានបន្ថែមឯកសារទៅក្នុងបញ្ជី",

  /* ---------- Received with a file ---------- */
  "{name} received": "បានទទួល {name}",
  "Link the uploaded file, or upload it now. It also appears in the documents below.":
    "ភ្ជាប់ឯកសារដែលបានផ្ទុកឡើង ឬផ្ទុកឡើងឥឡូវនេះ។ ឯកសារនេះក៏បង្ហាញក្នុងបញ្ជីឯកសារខាងក្រោមដែរ។",
  File: "ឯកសារភ្ជាប់",
  "No file yet": "មិនទាន់មានឯកសារភ្ជាប់",
  "Upload a file": "ផ្ទុកឯកសារឡើង",
  "Date received": "ថ្ងៃទទួល",
  "Mark received": "កត់ថាបានទទួល",
  "Open file": "បើកឯកសារ",

  /* ---------- Usual list ---------- */
  "Papers usually needed for {type}. Check them against the matter before asking the client.":
    "ឯកសារដែលតែងត្រូវការសម្រាប់ប្រភេទ «{type}»។ សូមពិនិត្យជាមួយរឿងនេះ មុននឹងស្នើសុំពីអតិថិជន។",
  "There is no usual list for this type yet. Add your own items.": "មិនទាន់មានបញ្ជីឯកសារធម្មតាសម្រាប់ប្រភេទនេះទេ។ សូមបន្ថែមឯកសារដោយខ្លួនឯង។",
  Added: "បានបន្ថែម",
  "Due date for the new items": "ថ្ងៃផុតកំណត់សម្រាប់ឯកសារថ្មី",
  "Optional. Shown to the client in the message.": "មិនចាំបាច់។ បង្ហាញជូនអតិថិជនក្នុងសារ។",
  "Add 1 document": "បន្ថែមឯកសារ 1",
  "Add {n} documents": "បន្ថែមឯកសារ {n}",

  /* ---------- Dashboard ---------- */
  "1 document waiting from clients": "កំពុងរង់ចាំឯកសារ 1 ពីអតិថិជន",
  "{n} documents waiting from clients": "កំពុងរង់ចាំឯកសារ {n} ពីអតិថិជន",
  "Oldest: {name} for {ref}, first asked {when}": "យូរជាងគេ៖ {name} សម្រាប់ {ref} ស្នើសុំលើកដំបូង {when}",
};
