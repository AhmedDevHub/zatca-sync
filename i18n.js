/* ZATCA sync — language (ar/en) and theme (light/dark/auto) */
(function () {
  'use strict';

  var LKEY = 'zatca-sync:lang';
  var TKEY = 'zatca-sync:theme';

  var EN = {
    /* shell */
    'فحص وتصدير بيانات فودكس': 'Validate and export Foodics data',
    'تثبيت التطبيق': 'Install app',
    'عن الأداة': 'About',
    'تُحفظ بياناتك على جهازك فقط': 'Your data stays on your device',
    'بياناتك في هذا التاب فقط وتُمسح عند الإغلاق': 'Your data lives in this tab only and is cleared when you close it',
    'في الذاكرة فقط': 'In memory only',
    'اختيار الشركة': 'Choose company',
    'شركاتي': 'Companies',
    'الشركة': 'Company',
    'الفرع': 'Branch',
    'الفرع:': 'Branch:',
    'شركة بدون اسم': 'Untitled company',
    'فرع بدون اسم': 'Untitled branch',
    'بدون اسم': 'Untitled',
    'تعديل الاسم': 'Rename',
    'خيارات': 'Options',
    'تعديل': 'Edit',
    'فتح': 'Open',
    'حفظ': 'Save',
    'إلغاء': 'Cancel',
    'تمام': 'Done',
    'إغلاق': 'Close',
    'حذف': 'Delete',
    'تأكيد': 'Confirm',
    'إنشاء': 'Create',
    'السابق': 'Previous',
    'اذهب': 'Go',
    'اعتماد': 'Apply',
    'تجاهل': 'Dismiss',
    'اختياري': 'optional',
    'الشركة': 'Company',

    /* tabs */
    'الإعدادات العامة': 'General settings',
    'عام': 'General',
    'الفروع': 'Branches',
    'المستندات': 'Documents',
    'التحقق والتصدير': 'Validate & export',
    'التحقق': 'Validate',

    /* general */
    'بيانات الإعدادات العامة': 'General settings data',
    'نفس ترتيب شاشة «عام» في فودكس. الحقول الرمادية تُملأ تلقائيًا.':
      'Same order as the General screen in Foodics. Grey fields are filled automatically.',
    'نصيحة': 'Tip',
    'ارفع شهادة السجل التجاري وشهادة الضريبة من تبويب «المستندات»، وسنقرأ منها اسم الشركة والسجل والرقم الضريبي ونقترحها عليك — لن تُكتب أي قيمة قبل موافقتك.':
      'Upload the commercial registration and the VAT certificate from the Documents tab. We read the company name, CR and VAT number from them and suggest them to you. Nothing is written before you approve it.',
    'محفوظ تلقائيًا': 'Saved automatically',
    'تم الحفظ': 'Saved',
    'حقول': 'fields',
    'العنوان الوطني (المملكة العربية السعودية)': 'National address (Saudi Arabia)',
    '© 2026 Ahmed Ashraf — جميع الحقوق محفوظة': '© 2026 Ahmed Ashraf — All rights reserved',
    'حقل': 'fields',

    /* branches */
    'لكل فرع عنوانه الوطني وبياناته الضريبية.': 'Every branch has its own national address and tax details.',
    'إضافة فرع': 'Add branch',
    'لا يوجد فروع بعد': 'No branches yet',
    'أضف الفرع الأول، ثم املأ بياناته من شاشة «تعديل الفرع» في فودكس.':
      'Add the first branch, then fill it in from the Edit branch screen in Foodics.',
    'كل فرع يظهر كورقة مستقلة في ملف Excel': 'Each branch becomes its own sheet in the Excel file',
    'أضف فرعًا للبدء': 'Add a branch to start',
    'أضف فرعًا أولًا': 'Add a branch first',
    'لم يُسجّل عنوان بعد': 'No address yet',
    'حذف الفرع': 'Delete branch',
    'كل الفروع': 'All branches',

    /* branch editor */
    'بنفس ترتيب شاشة «تعديل الفرع» في فودكس — من الأعلى للأسفل':
      'Same order as the Edit branch screen in Foodics, top to bottom',
    'اسم الفرع': 'Branch name',
    'رقم الفرع في فودكس': 'Branch number in Foodics',
    'البيانات الضريبية': 'Tax details',
    'أول ما يظهر في شاشة تعديل الفرع': 'The first thing on the Edit branch screen',
    'مجموعة ضريبية': 'Tax group',
    'اسم التسجيل الضريبي للفرع': 'Branch tax registration name',
    'الرقم الضريبي للفرع': 'Branch VAT number',
    'تجاوز مقصود': 'Deliberate override',
    'الرقم الضريبي للفرع مختلف عن الشركة بشكل مقصود': 'The branch VAT number differs from the company on purpose',
    'اتركه مغلقًا ليطابق رقم الشركة تلقائيًا': 'Leave it off to match the company number automatically',
    'ساعات العمل': 'Working hours',
    'صيغة 24 ساعة، مثل 09:00': '24-hour format, such as 09:00',
    'التواصل': 'Contact',
    'العنوان الوطني': 'National address',
    'لكل فرع عنوانه الوطني المستقل — من إثبات العنوان الوطني':
      'Every branch has its own national address, taken from the national address proof',
    'العنوان المختصر': 'Short address',
    'العنوان': 'Address',
    'رقم المبنى': 'Building number',
    'الرقم الفرعي': 'Secondary number',
    'المدينة': 'City',
    'الحي': 'District',
    'الشارع': 'Street',
    'اسم الشارع': 'Street name',
    'الرمز البريدي': 'Postal code',
    'الهاتف': 'Phone',
    'خط العرض': 'Latitude',
    'خط الطول': 'Longitude',
    'بيانات إضافية': 'More details',
    'بقية حقول شاشة الفرع': 'The remaining fields of the branch screen',
    'تطبيق عارض الطلبات': 'Orders app',
    'أعلى الفاتورة': 'Invoice top',
    'أسفل الفاتورة': 'Invoice bottom',
    'الفرع التالي': 'Next branch',
    'اسحب الصفوف لترتيبها.': 'Drag the rows to reorder them.',
    'تم ترتيب الفروع': 'Branch order saved',
    'جارٍ القراءة': 'Reading',
    'إعادة المحاولة': 'Try again',
    'تنزيل قارئ الصور': 'Downloading the reader',
    'تحضير الملف': 'Preparing the file',
    'قراءة نص الملف': 'Reading the file text',
    'تحويل الصفحات إلى صور': 'Turning pages into images',
    'قراءة الصورة': 'Reading the image',
    'استخراج القيم': 'Extracting values',
    'النص المقروء': 'Recognised text',
    'من OCR — راجعها': 'From OCR, check it',
    'قرأنا الصورة لكن لم نجد قيمًا نعرفها. انسخها يدويًا من الصورة.': 'We read the image but found no values we recognise. Copy them from the image by hand.',
    'لم نستطع قراءة نص من الصورة. انسخ القيم يدويًا.': 'We could not read any text from the image. Copy the values by hand.',
    'تعذر تشغيل قراءة الصور. انسخ القيم يدويًا من الصورة.': 'Reading images could not start. Copy the values from the image by hand.',
    'قُرئت بالتعرف الضوئي': 'Read by OCR',
    'لأعلى': 'Move up',
    'لأسفل': 'Move down',
    'اسحب للترتيب': 'Drag to reorder',
    'PDF أو صورة · حتى 20 ميجابايت للملف · أو أفلت الملفات في أي مكان في الصفحة':
      'PDF or image · up to 20 MB per file · or drop files anywhere on the page',
    'أفلت الملفات هنا': 'Drop the files here',

    /* general field labels */
    'اسم العمل': 'Business name',
    'اسم الشركة': 'Company name',
    'رقم الحساب': 'Account number',
    'تصنيف الشركة': 'Company category',
    'التصنيف الثانوي': 'Secondary category',
    'الدولة': 'Country',
    'العملة': 'Currency',
    'الفترة الضريبية': 'Tax period',
    'نوع الكيان': 'Entity type',
    'صفات الشركة': 'Company attributes',
    'حالة السجل': 'Registration status',
    'تاريخ التسجيل': 'Registration date',
    'تاريخ الإصدار': 'Issue date',
    'تاريخ نفاذ التسجيل': 'Registration expiry date',
    'رقم السجل التجاري': 'Commercial registration number',
    'السجل التجاري': 'Commercial registration',
    'الرقم الضريبي': 'VAT number',
    'اسم التسجيل الضريبي': 'Tax registration name',
    'رقم التسجيل الضريبي': 'Tax registration number',
    'اسم المكلف': 'Taxpayer name',
    'عنوان المكلف': 'Taxpayer address',
    'بداية العمل': 'Work start',
    'نهاية العمل': 'Work end',
    'نهاية يوم المخزون': 'Inventory day end',
    'الريال السعودي (محددة مسبقاً في النظام)': 'Saudi riyal (preset in the system)',

    /* documents */
    'مستندات الشركة': 'Company documents',
    'ارفع شهادة السجل التجاري وشهادة الضريبة وإثبات العنوان الوطني. تُقرأ داخل جهازك ولا تُرسل لأي مكان.':
      'Upload the commercial registration, the VAT certificate and the national address proof. They are read on your device and never sent anywhere.',
    'لا اقتراحات': 'No suggestions',
    'اسحب الملفات هنا أو اخترها من جهازك': 'Drag files here or pick them from your device',
    'PDF أو صورة · حتى 20 ميجابايت للملف': 'PDF or image · up to 20 MB per file',
    'اختيار ملفات': 'Choose files',
    'اقتراحات من المستندات': 'Suggestions from documents',
    'راجع كل قيمة قبل اعتمادها. ما تعتمده يُسجَّل مع مصدره في ملف Excel.':
      'Review every value before applying it. What you apply is recorded with its source in the Excel file.',
    'لم ترفع مستندات بعد': 'No documents uploaded yet',
    'عرض الصورة': 'View image',
    'حذف المستند': 'Delete document',
    'تعذرت القراءة': 'Could not read',
    'صورة': 'Image',
    'لا قيم': 'No values',
    'صورة — للمراجعة اليدوية': 'Image, for manual review',
    'أعد رفع الصورة لعرضها': 'Upload the image again to view it',
    'شهادة السجل التجاري': 'Commercial registration certificate',
    'شهادة ضريبة القيمة المضافة': 'VAT certificate',
    'إثبات العنوان الوطني': 'National address proof',
    'تعذر قراءة هذا الملف. جرّب نسخة أوضح أو أدخل البيانات يدويًا.':
      'This file could not be read. Try a clearer copy or enter the data manually.',
    'قرأنا الملف لكن لم نجد قيمًا نعرفها. أدخل البيانات يدويًا.':
      'We read the file but found no values we recognise. Enter the data manually.',
    'الصور لا تُقرأ تلقائيًا. سنعرضها لك بجانب الحقول لتنسخ منها.':
      'Images are not read automatically. We show them next to the fields so you can copy from them.',
    'انسخ القيم من الصورة إلى الحقول. لا يتم استخراجها تلقائيًا.':
      'Copy the values from the image into the fields. They are not extracted automatically.',
    'نوع الملف غير مدعوم. استخدم PDF أو صورة.': 'Unsupported file type. Use a PDF or an image.',

    /* check & export */
    'جاهزية الملف': 'File readiness',
    'إجمالي الحقول': 'Total fields',
    'مكتملة': 'Filled',
    'فارغة': 'Empty',
    'تصدير ملف Excel': 'Export Excel file',
    'ورقة عامة + ورقة لكل فرع + ملخص': 'General sheet + one sheet per branch + summary',
    'الفحص': 'Check',
    'سليم': 'Clean',
    'يحتاج إصلاح': 'Needs fixing',
    'لا أخطاء': 'No errors',
    'لا توجد أخطاء': 'No errors',
    'كل الأرقام والعناوين مطابقة للقواعد. يمكنك التصدير الآن.':
      'Every number and address matches the rules. You can export now.',
    'تفصيل الفروع': 'Branch breakdown',
    'نسخة احتياطية': 'Backup',
    'بياناتك محفوظة على هذا الجهاز فقط. خُذ نسخة قبل تغيير المتصفح.':
      'Your data is stored on this device only. Take a copy before changing browser.',
    'تنزيل نسخة JSON': 'Download JSON copy',
    'تنزيل نسخة احتياطية': 'Download backup',
    'استيراد نسخة': 'Import a copy',
    'ملاحظة': 'note',
    'ملاحظات': 'notes',
    'مكتمل': 'Complete',
    'ناقص': 'Missing',
    'إدخال يدوي': 'Manual entry',
    'البيانات الأساسية للسجل التجاري': 'Basic commercial registration data',
    'بيانات صاحب العنوان': 'Address holder details',
    'تفاصيل العنوان': 'Address details',
    'شهادة السجل التجاري — الرقم الوطني الموحد': 'Commercial registration — unified national number',
    'شهادة السجل التجاري — اسم الشركة': 'Commercial registration — company name',
    'مستند': 'Document',
    'اسم': 'Name',
    'صورة — للمراجعة اليدوية': 'Image — for manual review',
    '؟': '?',
    'لكل فرع عنوانه الوطني وبياناته الضريبية. اسحب الصفوف لترتيبها.':
      'Every branch has its own national address and tax details. Drag the rows to reorder them.',
    'فحص وتصدير بيانات فودكس في ملف Excel': 'Validate and export Foodics data into an Excel file',
    'أداة عربية تجمع بيانات الشركة والفروع (السجل التجاري، الرقم الضريبي، العنوان الوطني)، تفحصها قبل التصدير، وتُخرج ملف Excel بنفس ترتيب وصياغة شيت بيانات فودكس: ورقة للإعدادات العامة، وورقة لكل فرع، وورقة ملخص في النهاية.':
      'A tool that collects the company and branch data (commercial registration, VAT number, national address), validates it before export, and produces an Excel file in the same order and wording as the Foodics data sheet: a sheet for the general settings, one sheet per branch, and a summary sheet at the end.',
    'الرقم الضريبي: 15 رقمًا، يبدأ وينتهي بالرقم 3.': 'VAT number: 15 digits, starting and ending with 3.',
    'رقم السجل التجاري: 10 أرقام.': 'Commercial registration: 10 digits.',
    'الرمز البريدي: 5 أرقام.': 'Postal code: 5 digits.',
    'العنوان المختصر: 4 أحرف إنجليزية ثم 4 أرقام، وآخر 4 أرقام تطابق رقم المبنى.':
      'Short address: 4 English letters then 4 digits, and the last 4 digits match the building number.',
    'أجزاء العنوان الوطني (الشارع، الحي، المدينة، الرمز البريدي) لا بد أن تتوافق مع العنوان المختصر وسطر العنوان.':
      'The national address parts (street, district, city, postal code) must agree with the short address and the address line.',
    'الرقم الضريبي للفرع يطابق رقم الشركة إلا إذا فعّلت «تجاوز مقصود».':
      'The branch VAT number matches the company number unless Deliberate override is on.',
    'لا أخطاء تمنع التصدير. كل شيء سليم.': 'Nothing blocks export. Everything checks out.',
    'مثال: الرياض - حي العليا': 'For example: Riyadh - Al Olaya',
    'الرياض، حي العليا، طريق الملك فهد، 12211': 'Riyadh, Al Olaya, King Fahd Road, 12211',
    'المدينة، الحي، الشارع، الرقم البريدي': 'City, district, street, postal code',
    'اسم المدينة': 'City name',
    'اسم الحي': 'District name',
    'ارفع شهادة السجل التجاري وشهادة الضريبة وإثبات العنوان الوطني أو صورة شاشة فودكس. تُقرأ داخل جهازك ولا تُرسل لأي مكان.':
      'Upload the commercial registration, the VAT certificate, the national address proof or a Foodics screen photo. They are read on your device and never sent anywhere.',
    'بيانات الشركة': 'Company data',
    'نفس ترتيب شاشة «عام» في فودكس. كل قيمة تظهر مع مصدرها.': 'Same order as the General screen in Foodics. Every value shows where it came from.',
    'لكل فرع عنوانه الوطني المستقل': 'Every branch has its own national address',
    'الملخص': 'Summary',
    'تصدير Excel': 'Export Excel',
    'فرع بدون اسم': 'Untitled branch',
    'الرياض': 'Riyadh',
    'حي العليا': 'Al Olaya',
    'مثال: الرياض - حي العليا': 'For example: Riyadh - Al Olaya',
    'من بيانات الشركة': 'From company data',
    'قيمة افتراضية في النظام': 'Preset in the system',
    'غير متوفر في المستندات المرفقة': 'Not available in the attached documents',

    /* toasts / modals */
    'تم حذف الفرع': 'Branch deleted',
    'تم حذف المستند': 'Document deleted',
    'تم استيراد النسخة': 'Backup imported',
    'الملف غير صالح': 'Invalid file',
    'تم إنشاء الملف': 'File created',
    'تم اعتماد «': 'Applied «',
    'سيتم حذف «': 'This deletes «',
    '» من هذا الجهاز.': '» from this device.',
    'تعذر إنشاء الملف: ': 'Could not create the file: ',
    'تعذر الحفظ على هذا الجهاز — المساحة ممتلئة؟': 'Could not save on this device. Is storage full?',
    'تمت إضافة المستندات': 'Documents added',
    'جاري قراءة ': 'Reading ',
    'تعذرت قراءة ': 'Could not read ',

    /* about */
    'قواعد الفحص': 'Validation rules',
    'حقوق الملكية': 'Copyright',
    'ملخص البيانات': 'Data summary',
    'قابل للتثبيت على الشاشة الرئيسية': 'Installable on the home screen',
    'يعمل بدون إنترنت': 'Works offline',
    'بياناتك على جهازك': 'Your data on your device',
    'من سفاري: اضغط زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية».':
      'On Safari: tap the share button ⬆︎ then “Add to Home Screen”.',
    'من Chrome أو Edge: اضغط أيقونة التثبيت في شريط العنوان، أو من القائمة ⋮ اختر «تثبيت التطبيق».':
      'On Chrome or Edge: click the install icon in the address bar, or choose “Install app” from the ⋮ menu.',
    'تم التثبيت': 'Installed',

    /* validation messages */
    'الرقم الضريبي يجب أن يكون 15 رقمًا ويبدأ وينتهي بالرقم 3.':
      'The VAT number must be 15 digits, starting and ending with 3.',
    'رقم السجل التجاري يجب أن يكون 10 أرقام.': 'The commercial registration must be 10 digits.',
    'الرمز البريدي يجب أن يكون 5 أرقام.': 'The postal code must be 5 digits.',
    'العنوان المختصر يجب أن يكون 4 أحرف إنجليزية ثم 4 أرقام (مثال: RRAA1234).':
      'The short address must be 4 English letters then 4 digits (for example RRAA1234).',
    'رقم المبنى يجب أن يكون 4 أرقام.': 'The building number must be 4 digits.',
    'الرقم الفرعي يجب أن يكون 4 أرقام.': 'The secondary number must be 4 digits.',
    'الوقت يجب أن يكون بصيغة 24 ساعة مثل 09:30.': 'The time must use 24-hour format, such as 09:30.',
    'خط العرض يجب أن يكون رقمًا بين -90 و 90.': 'Latitude must be a number between -90 and 90.',
    'خط الطول يجب أن يكون رقمًا بين -180 و 180.': 'Longitude must be a number between -180 and 180.',
    'الهاتف يجب أن يكون رقمًا سعوديًا صحيحًا (مثال: 0551234567 أو 0112345678).':
      'The phone must be a valid Saudi number (for example 0551234567 or 0112345678).',
    'الرقم الضريبي للشركة غير مسجّل، فلا يمكن التأكد من تطابق رقم الفرع معه.':
      'The company VAT number is not set, so the branch number cannot be matched against it.',
    'الرقم الضريبي للفرع مختلف عن الرقم الضريبي للشركة. لو ده مقصود فعّل «تجاوز مقصود» على الحقل.':
      'The branch VAT number differs from the company. If that is on purpose, turn on Deliberate override on the field.',
    'سجل الفرع مختلف عن سجل الشركة. طبيعي لو للفرع سجل مستقل، تأكد فقط أنه مقصود.':
      'The branch registration differs from the company. That is normal for an independent branch registration, just make sure it is intended.',
    'الرقم الفرعي في العنوان الوطني 4 أرقام.': 'The secondary number in the national address is 4 digits.',
    'رقم المبنى مطلوب للتحقق من تطابقه مع العنوان المختصر.':
      'The building number is needed to check it against the short address.'
  };

  var RULES = [
    [/^(\d+) مستند تم، (\d+) تعذرت قراءته$/, function (a, b) { return a + ' read, ' + b + ' could not be read'; }],
    [/^(.+) — رقم التسجيل الضريبي$/, function (a) { return a + ' — tax registration number'; }],
    [/^(.+) — اسم المكلف$/, function (a) { return a + ' — taxpayer name'; }],
    [/^(.+) — رقم السجل التجاري$/, function (a) { return a + ' — commercial registration number'; }],
    [/^(.+) — عنوان المكلف$/, function (a) { return a + ' — taxpayer address'; }],
    [/^لا أخطاء تمنع التصدير\. (\d+) ملاحظة تحتاج نظرة\.$/, function (n) { return 'Nothing blocks export. ' + n + (n === '1' ? ' note needs a look.' : ' notes need a look.'); }],
    [/^(.+) · (\d+) كيلوبايت$/, function (a, n) { return tr(a) + ' · ' + n + ' KB'; }],
    [/^(\d+)\s*من\s*(\d+)\s*حقل\s*·\s*(\d+)%$/, function (a, b, p) { return a + ' of ' + b + ' fields · ' + p + '%'; }],
    [/^(\d+)\s*فرع$/, function (n) { return n + (n === '1' ? ' branch' : ' branches'); }],
    [/^(\d+)\s*شركة$/, function (n) { return n + (n === '1' ? ' company' : ' companies'); }],
    [/^(\d+)\s*حقل$/, function (n) { return n + ' fields'; }],
    [/^(\d+)\s*حقول$/, function (n) { return n + ' fields'; }],
    [/^(\d+)\s*قيمة$/, function (n) { return n + ' values'; }],
    [/^(\d+)\s*مستند$/, function (n) { return n + (n === '1' ? ' document' : ' documents'); }],
    [/^(\d+)\s*مستند مرفوع$/, function (n) { return n + (n === '1' ? ' document uploaded' : ' documents uploaded'); }],
    [/^(\d+)\s*ملاحظة$/, function (n) { return n + (n === '1' ? ' note' : ' notes'); }],
    [/^(\d+)\s*ملاحظة تحتاج نظرة\.$/, function (n) { return n + (n === '1' ? ' note needs a look.' : ' notes need a look.'); }],
    [/^(\d+)\s*خطأ$/, function (n) { return n + (n === '1' ? ' error' : ' errors'); }],
    [/^(\d+)\s*خطأ يجب إصلاحه قبل التصدير\.$/, function (n) { return n + (n === '1' ? ' error must be fixed before export.' : ' errors must be fixed before export.'); }],
    [/^(\d+)\s*خطأ لازم يتصلح قبل التصدير$/, function (n) { return n + (n === '1' ? ' error must be fixed before export' : ' errors must be fixed before export'); }],
    [/^(\d+)\s*اقتراح بانتظارك$/, function (n) { return n + (n === '1' ? ' suggestion waiting' : ' suggestions waiting'); }],
    [/^(\d+)%\s*مكتمل$/, function (n) { return n + '% complete'; }],
    [/^(\d+)\s*من\s*(\d+)\s*حقل$/, function (a, b) { return a + ' of ' + b + ' fields'; }],
    [/^الفرع:\s*(.+)$/, function (n) { return 'Branch: ' + n; }],
    [/^الرقم الضريبي\s+(\S+)\s*·\s*(\d+)\s*فرع\s*·\s*(\d+)%\s*مكتمل$/,
      function (v, c, p) { return 'VAT ' + v + ' · ' + c + (c === '1' ? ' branch' : ' branches') + ' · ' + p + '% complete'; }],
    [/^(\d+)\s*فرع\s*·\s*(\d+)%\s*مكتمل$/, function (c, p) { return c + (c === '1' ? ' branch' : ' branches') + ' · ' + p + '% complete'; }],
    [/^آخر تعديل\s*(.+)$/, function (d) { return 'Last edited ' + d; }],
    [/^قبل\s*(\d+)\s*دقيقة$/, function (n) { return n + ' min ago'; }],
    [/^قبل\s*(\d+)\s*ساعة$/, function (n) { return n + ' h ago'; }],
    [/^قبل\s*(\d+)\s*يوم$/, function (n) { return n + ' d ago'; }],
    [/^س\.ت\s*(\S+)$/, function (n) { return 'CR ' + n; }],
    [/^لا يوجد سجل تجاري$/, function () { return 'No commercial registration'; }],
    [/^الرقم الفرعي في العنوان الوطني (\d+) أرقام\.$/, function () { return 'The secondary number in the national address is 4 digits.'; }],
    [/^الرمز البريدي داخل العنوان \((.+)\) لا يطابق حقل الرمز البريدي \((.+)\)\.$/,
      function (a, b) { return 'The postal code in the address (' + a + ') does not match the postal code field (' + b + ').'; }],
    [/^سطر العنوان لا يذكر الرمز البريدي \((.+)\)\.$/, function (a) { return 'The address line does not mention the postal code (' + a + ').'; }],
    [/^سطر العنوان لا يذكر الحي المكتوب في حقل الحي \((.+)\)\.$/, function (a) { return 'The address line does not mention the district written in the district field (' + a + ').'; }],
    [/^سطر العنوان لا يذكر المدينة المكتوبة في حقل المدينة \((.+)\)\.$/, function (a) { return 'The address line does not mention the city written in the city field (' + a + ').'; }],
    [/^آخر 4 أرقام في العنوان المختصر \((.+)\) لا تطابق رقم المبنى \((.+)\)\.$/,
      function (a, b) { return 'The last 4 digits of the short address (' + a + ') do not match the building number (' + b + ').'; }],
    [/^(.+) (\d+)%$/, function (a, n) { return tr(a) + ' ' + n + '%'; }]
  ];

  var ATTRS = ['placeholder', 'title', 'aria-label'];

  function lang() { return localStorage.getItem(LKEY) === 'en' ? 'en' : 'ar'; }
  function setLang(l) {
    localStorage.setItem(LKEY, l === 'en' ? 'en' : 'ar');
    document.documentElement.lang = l === 'en' ? 'en' : 'ar';
    document.documentElement.dir = l === 'en' ? 'ltr' : 'rtl';
    document.dispatchEvent(new CustomEvent('zs:lang'));
  }

  function themePref() {
    var v = localStorage.getItem(TKEY);
    return v === 'dark' || v === 'light' ? v : 'auto';
  }
  function resolvedTheme() {
    var p = themePref();
    if (p !== 'auto') return p;
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function applyTheme() {
    var t = resolvedTheme();
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0B1220' : '#0B5F59');
    var b = document.querySelector('[data-action="theme"]');
    if (b) {
      b.setAttribute('title', t === 'dark' ? (lang() === 'en' ? 'Light theme' : 'الوضع الفاتح') : (lang() === 'en' ? 'Dark theme' : 'الوضع الداكن'));
      b.setAttribute('aria-label', b.getAttribute('title'));
      b.innerHTML = window.ZUI.icon(t === 'dark' ? 'sun' : 'moon', 19);
    }
  }
  function setTheme(p) {
    localStorage.setItem(TKEY, p);
    applyTheme();
    document.dispatchEvent(new CustomEvent('zs:theme'));
  }

  function tr(text) {
    if (!text) return text;
    var key = text.replace(/^\s+|\s+$/g, '');
    if (!key) return text;
    if (EN[key]) return text.replace(key, EN[key]);
    for (var i = 0; i < RULES.length; i++) {
      var m = key.match(RULES[i][0]);
      if (m) {
        var out = RULES[i][1].apply(null, m.slice(1));
        return text.replace(key, out);
      }
    }
    return text;
  }

  var AR = /[\u0600-\u06FF]/;

  function walk(root) {
    if (!root) return;
    var nodes = [];
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) {
      if (n.parentNode && n.parentNode.closest && n.parentNode.closest('[data-no-i18n],script,style')) continue;
      if (AR.test(n.nodeValue)) nodes.push(n);
    }
    nodes.forEach(function (t) { var v = tr(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; });

    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    Array.prototype.forEach.call(els, function (el) {
      if (el.closest('[data-no-i18n]')) return;
      ATTRS.forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && AR.test(v)) { var nv = tr(v); if (nv !== v) el.setAttribute(a, nv); }
      });
    });
  }

  function apply(root) {
    if (lang() !== 'en') return;
    walk(root || document.getElementById('app') || document.body);
  }

  window.ZI18N = {
    lang: lang, setLang: setLang, apply: apply, tr: tr,
    themePref: themePref, resolvedTheme: resolvedTheme, setTheme: setTheme, applyTheme: applyTheme
  };

  /* boot: language + theme before first paint of the app */
  document.documentElement.lang = lang();
  document.documentElement.dir = lang() === 'en' ? 'ltr' : 'rtl';
  applyTheme();
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (themePref() === 'auto') applyTheme(); };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  } catch (e) { /* ignore */ }
})();
