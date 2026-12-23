/* Storefront English translation layer. Arabic is the source language; the admin area stays Arabic. */
(function () {
  if (document.documentElement.lang !== 'en') return;
  // Latin/display faces are only used in English mode, so Arabic visitors never fetch them
  var gf = document.createElement('link'); gf.rel = 'stylesheet';
  gf.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:wght@500;600;700&family=Amiri:wght@400;700&display=swap';
  document.head.appendChild(gf);
  var D = {
    'إنستا باي (QR أو رقم)': 'InstaPay (QR or number)',
    'العدد': 'Count', 'مشاركة': 'Share', 'الأسعار': 'Prices', 'الألوان المتاحة': 'Available colors',
    'تفاصيل المنتج': 'Product details', 'غير محدد': 'Not set', 'اللون المختار': 'Selected color',
    'البريد أو اسم المستخدم': 'Email or username', 'الإجمالي': 'Total',
    'إتمام الطلب': 'Checkout', 'الكمية': 'Quantity',
    'بيانات التوصيل': 'Delivery details', 'طريقة الدفع': 'Payment method', 'ملاحظات (اختياري)': 'Notes (optional)',
    'المحافظة': 'Governorate', 'المنطقة / الحي': 'Area', 'العنوان بالتفصيل': 'Full address',
    'الاسم': 'Name', 'رقم الموبايل': 'Mobile number', 'تأكيد الطلب': 'Confirm order',
    'سعر الجملة': 'Wholesale price', 'سعر نصف الجملة': 'Half-wholesale price', 'سعر القطاعي': 'Retail price',
    'أضف إلى السلة': 'Add to cart', 'اختر لوناً وكمية': 'Pick a color and quantity', 'حدّد الكمية': 'Set the quantity',
    'إزالة المنتج': 'Remove product', 'السلة فارغة': 'Your cart is empty', 'أضف منتجات لتبدأ طلبك.': 'Add products to start an order.',
    'ابحث باسم اللون أو رقمه…': 'Search by color name or code…',
    'المبلغ لا يشمل الشحن. تتواصل معك شركة الشحن لتحديده.': 'The total excludes shipping; the shipping company will confirm it.',
    'شارك المنتج': 'Share this product', 'نسخ اللينك': 'Copy link', 'يكمل معاه': 'Goes well with', 'شغل عملاءنا': "Customers' work",
    'شارك صورة شغلك': 'Share a photo of your work', 'لسه مفيش صور منشورة للمنتج ده.': 'No published photos for this product yet.',
    'تم نسخ لينك المنتج': 'Product link copied', 'اختار اللون الأول': 'Pick the color first', 'تمت الإضافة للسلة': 'Added to cart',
    'اكتب عدد الأمتار الأول': 'Enter the meters first', 'احسب': 'Calculate', 'عدد الأمتار': 'Meters', 'تعليق قصير (اختياري)': 'Short caption (optional)', 'الصورة': 'Photo',
    'أوافق إن برايت تنشر الصورة على الموقع ومعاها اسمي الأول، والفريق بيراجع الصورة قبل النشر.': 'I agree that Bright may publish this photo on the site with my first name; the team reviews it before publishing.',
    'إرسال للمراجعة': 'Send for review', 'وصلتنا صورتك ✓': 'We received your photo', 'هنراجعها وننشرها بعد الموافقة، وهنكلمك لو محتاجين حاجة.': 'We will review it and publish it after approval, and contact you if we need anything.',
    'بنرفع الصورة…': 'Uploading the photo…', 'نوع الخيط واسم الشغل': 'Yarn type and project name', 'اكتب اسمك': 'Enter your name',
    'كل الألوان متاحة للاختيار، والتوفر بيتأكد من فريقنا بعد الطلب.': 'Every color can be selected; our team confirms availability after you order.',
    'التوفر بيتأكد من فريقنا بعد الطلب قبل الشحن.': 'Our team confirms availability after you order, before shipping.',
    'تخطَّ إلى المحتوى': 'Skip to content', 'برايت للخيوط': 'Bright Yarns', 'بحث': 'Search',
    'ابحث عن منتج أو كود لون: W001، كروشيه…': 'Search a product or color code: W001, crochet…',
    'برايت للخيوط — متجر الجملة والقطاعي': 'Bright Yarns — wholesale & retail store',
    'طلباتي': 'My orders', 'دخول': 'Sign in', 'خروج': 'Sign out', 'لوحة التحكم': 'Dashboard', 'السلة': 'Cart',
    'خيوط برايت': 'Bright Yarns', 'برايت شركة مصرية رائدة تقدّم مجموعات متميّزة من خيوط الحياكة اليدوية والخيوط، ونفخر بحصولنا على شهادة الأيزو (ISO).': 'Bright Yarns is a premier Egyptian company that offers various outstanding collections of hand knitting yarns & threads. We are proud to be ISO certified.', 'واتساب': 'WhatsApp', 'انستجرام': 'Instagram', 'فيسبوك': 'Facebook',
    'فودافون كاش': 'Vodafone Cash', 'فودافون كاش (تحوّل ثم تؤكد التحويل)': 'Vodafone Cash (transfer, then confirm the transfer)', 'الدفع بفودافون كاش أو بإنستا باي.': 'Pay by Vodafone Cash or Instapay.', 'الدفع عند الاستلام، أو بفودافون كاش، أو بإنستا باي.': 'Pay on delivery, by Vodafone Cash, or by Instapay.',
    'الدفع عبر رابط إنستا باي': 'Pay with InstaPay link',
    'نتائج الألوان': 'Color results', 'نوصّل لكل المحافظات': 'Delivery to all governorates', 'نتواصل معك لتأكيد الطلب': 'We contact you to confirm your order', 'بيانات التوصيل': 'Delivery details',
    'المبلغ لا يشمل الشحن. تتواصل معك شركة الشحن لتحديده.': 'Total excludes shipping. The shipping company will contact you with the cost.',
    'خيوط قطن مصري، بمئات الألوان': 'Egyptian cotton thread, in hundreds of colors',
    'كوتن بارليه وكروشيه ومالونيه ومكرمية وخيوط حياكة من مصنع برايت. اطلب بالقطعة أو بالجملة، ويتحدد السعر تلقائياً حسب كمية طلبك.': 'Pearl cotton, crochet yarn, embroidery floss, macrame and sewing thread from the Bright factory. Order by the piece or in bulk, and the price adjusts automatically to your quantity.',
    'تصفّح المنتجات': 'Browse products', 'تسوّق بحسب اللون': 'Shop by color',
    'قطن مصري 100%': '100% Egyptian cotton', 'محرر لنعومة ولمعان': 'Gassed for softness and sheen',
    'ألوان ثابتة': 'Colorfast dyes', 'صبغات أوروبية عالية الجودة': 'High-quality European dyes',
    'سعر الجملة تلقائياً': 'Automatic wholesale pricing', 'شحن لكل المحافظات': 'Shipping to all governorates', 'التكلفة تظهر قبل التأكيد': 'Cost shown before you confirm',
    'المنتجات': 'Products', 'الكل': 'All', 'إلغاء': 'Cancel', 'كتالوج': 'Catalog',
    'اختر لوناً لتعرف أي المنتجات متوفرة به': 'Pick a color to see which products come in it',
    'لا توجد منتجات مطابقة': 'No matching products', 'جرّب كلمة بحث أخرى أو امسح الفلاتر.': 'Try another search or clear the filters.',
    'كوتن بارليه': 'Pearl cotton', 'تطريز': 'Embroidery', 'كروشيه': 'Crochet', 'أكريليك': 'Acrylic', 'كتان': 'Linen', 'مكرمية': 'Macrame', 'سلسلة': 'Chain', 'خيوط حياكة': 'Sewing thread',
    'قطاعي': 'Retail', 'نصف جملة': 'Half-wholesale', 'جملة': 'Wholesale', 'مجاني': 'Free', 'ملغي': 'Cancelled',
    'علبة': 'box', 'كيلو': 'kg', 'شلة': 'skein', 'بكرة': 'spool', 'كون': 'cone', 'وحدة': 'unit',
    'أضف إلى السلة': 'Add to cart', 'اختر لوناً وكمية': 'Pick a color and quantity', 'حدّد الكمية': 'Set the quantity', 'اختر اللون والكمية': 'Pick a color and quantity', 'اختر الكمية': 'Pick a quantity',
    'اختر الألوان (اضغط على اللون لتكبير الصورة وإضافته)': 'Choose colors (tap a color to enlarge the photo and add it)',
    'ابحث باسم اللون أو رقمه…': 'Search by color code…', 'لا توجد ألوان مطابقة.': 'No matching colors.', 'لا توجد ألوان متاحة لهذا المنتج حالياً.': 'No colors are available for this product right now.',
    'المواصفات': 'Specifications', 'الوزن': 'Weight', 'عدد البكر / القطع': 'Count', 'الطول': 'Length', 'الخامة': 'Material', 'المقاس / الإبر المناسبة': 'Size / needles', 'الاستخدام': 'Use',
    'تكبير': 'Enlarge', 'إغلاق': 'Close', 'السابق': 'Previous', 'التالي': 'Next', 'إنقاص': 'Decrease', 'زيادة': 'Increase', 'الكمية': 'Quantity',
    'تمت الإضافة إلى السلة': 'Added to cart', 'الإجمالي': 'Total', 'المجموع': 'Subtotal', 'الشحن': 'Shipping', 'المنتجات ': 'Products ',
    'السلة فارغة': 'Your cart is empty', 'أضف منتجات لتبدأ طلبك.': 'Add products to start your order.', 'متابعة التسوق': 'Continue shopping', 'متابعة طلباتي': 'View my orders',
    'إتمام الطلب': 'Checkout', 'ملخص الطلب': 'Order summary', 'بيانات الشحن': 'Shipping details',
    'لا تحتاج لإنشاء حساب: اكتب بياناتك وسنراجع الطلب ونتواصل معك.': 'No account needed: enter your details and we will review the order and contact you.',
    'الاسم': 'Name', 'رقم الموبايل': 'Mobile number', 'المحافظة': 'Governorate', 'اختر المحافظة': 'Choose a governorate', 'المنطقة / الحي': 'Area / district', 'العنوان بالتفصيل': 'Full address',
    'الشارع، رقم العمارة، الدور، علامة مميزة': 'Street, building number, floor, landmark',
    'طريقة الدفع': 'Payment method', 'الدفع': 'Payment', 'عند الاستلام': 'Cash on delivery', 'محفظة إلكترونية': 'E-wallet', 'إنستا باي': 'Instapay',
    'ملاحظات': 'Notes', 'تأكيد الطلب': 'Place order', 'تم استلام طلبك': 'Order received', 'رقم الطلب': 'Order number',
    'تتبّع طلب برقمه': 'Track an order by number', 'تتبّع': 'Track', 'عرض': 'View', 'لا توجد طلبات على هذا الجهاز أو الحساب بعد.': 'No orders on this device or account yet.',
    'لا يوجد طلب بهذه البيانات': 'No order found with these details',
    'تسجيل الدخول': 'Sign in', 'إنشاء حساب': 'Create account', 'إنشاء حساب جديد': 'Create a new account', 'لدي حساب بالفعل': 'I already have an account', 'إنشاء الحساب': 'Create account',
    'البريد الإلكتروني': 'Email', 'كلمة المرور': 'Password', 'الحساب اختياري، ويمكنك الطلب كضيف.': 'An account is optional; you can order as a guest.',
    'الشراء': 'Buying', 'تواصل معنا': 'Contact us', 'تواصل مع برايت على واتساب': 'Chat with Bright on WhatsApp', 'واتساب': 'WhatsApp',
    'مصنع مصري لخيوط القطن والبوليستر: كوتن بارليه، كروشيه، تطريز، مكرمية وخيوط حياكة. نبيع بالقطعة.': 'An Egyptian factory for cotton and polyester thread: pearl cotton, crochet, embroidery, macrame and sewing thread. We sell by the piece.',
    'الدفع عند الاستلام، أو بمحفظة إلكترونية، أو بإنستا باي.': 'Pay on delivery, by e-wallet, or by Instapay.',
    'بانتظار المراجعة': 'Pending review', 'قيد التجهيز': 'Being prepared', 'تم الشحن': 'Shipped', 'تم التسليم': 'Delivered', 'مدفوع': 'Paid', 'غير مدفوع': 'Unpaid',
    'تعذر التنزيل': 'Download failed', 'حدث خطأ': 'Something went wrong',
    'إزالة المنتج': 'Remove', 'لا تحتاج لإنشاء حساب. اكتب بياناتك وأكّد الطلب.': 'No account needed. Enter your details and confirm the order.', 'ملاحظات (اختياري)': 'Notes (optional)', 'الدفع عند الاستلام': 'Cash on delivery',
    'كروشيه رفيع، تطريز، دانتيل ومفارش': 'Fine crochet, embroidery, lace and doilies', 'شنط، قبعات، إكسسوارات': 'Bags, hats, accessories', 'شنط وإكسسوارات كروشيه': 'Crochet bags and accessories', 'تعليقات حائط، شنط، شباشب، ديكور': 'Wall hangings, bags, slippers, decor', 'خياطة وحياكة': 'Sewing and knitting', 'خياطة وحياكة منزلية': 'Home sewing and knitting',
    'قطاعي': 'Retail'
  };

  Object.assign(D, {'السعر':'Price',"منتج واحد":"1 product","لون واحد":"1 color","طابق لون من صورة":"Match a color from a photo"});
  Object.assign(D, {'السعر':'Price',"استخدم بيانات آخر طلب":"Use the details from my last order","تمت تعبئة بيانات آخر طلب على الجهاز ده":"Filled in from the last order on this device"});
  Object.assign(D, {'السعر':'Price',"العنوان: المنطقة الصناعية الثالثة، السادس من أكتوبر، الجيزة، مصر":"Address: Third Industrial Zone, 6th of October, Giza, Egypt","اتصال وواتساب:":"Call & WhatsApp:","اتصال":"Call"});
  Object.assign(D, {'السعر':'Price',"الرئيسية":"Home","ثبّت تطبيق برايت على موبايلك":"Install the Bright app on your phone","تثبيت":"Install","واتساب:":"WhatsApp:","قطن مصري 100% طبقتين": "100% Egyptian cotton, 2-ply", "محرر مما يكسبه نعومة ومتانة ولمعان": "Gassed for softness, strength and sheen", "مصبوغ بصبغات أوروبية عالية الجودة": "Dyed with high-quality European dyes", "ألوان زاهية ثابتة لا تتغير": "Vivid, colorfast shades that do not fade", "تحتوي العلبة على (10) بكرات": "10 spools per box", "وزن البكرة (10) جرام": "10 g per spool", "طول الخيط بالبكرة (80) متر": "80 m of thread per spool", "متوفر عدد 200 لون قابلة للزيادة": "200 colors available, and growing", "يوجد منها خيوط ذات اللون الواحد وأخرى ذات ألوان متعددة الدرجات (جنحاه)": "Available in single-color and multi-shade threads", "مسك الخيط أدق درجة من برايت الأساسية": "A finer hand than the standard Bright", "محرر مرتين مما يكسبه نعومة ومتانة ولمعان": "Gassed twice for softness, strength and sheen", "طول الخيط بالبكرة أكثر من (80) متر": "More than 80 m of thread per spool", "خيوط تطريز قطنية زاهية مصنوعة من قطن مصري طويل التيلة 100%": "Vivid cotton embroidery floss made from 100% long-staple Egyptian cotton", "مناسب لجميع أنواع مشاريع التطريز اليدوي": "Suitable for every kind of hand-embroidery project", "خيط ناعم متعدد الطبقات قابل للتقسيم إلى ستة خيوط متساوية": "Soft multi-ply thread that splits into six equal strands", "خيوط زاهية محررة مرتين مما يكسبها نعومة ومتانة ولمعان": "Vivid threads, gassed twice for softness, strength and sheen", "تحتوي العلبة على (12) شلة": "12 skeins per box", "وزن الشلة (2) جرام": "2 g per skein", "طول الخيط بالشلة (8) متر": "8 m of thread per skein", "متوفر عدد 250 لون قابلة للزيادة": "250 colors available, and growing", "شلات كروشيه قطن مصري 100% أربعة طبقات": "100% Egyptian cotton crochet skeins, 4-ply", "وزن الشلة (100) جرام": "100 g per skein", "طول الخيط بالشلة (250) متر": "250 m of thread per skein", "تستخدم معه إبر مقاس (1.5 مللي – 3 مللي)": "Use with needles 1.5 to 3 mm", "متوفر منه العديد من الألوان القابلة للزيادة": "Many colors available, and growing", "مسك الخيط أسمك درجة من الكروشيه بلس": "A thicker hand than Cottonish Plus", "طول الخيط بالشلة (200) متر": "200 m of thread per skein", "تستخدم معه إبر مقاس (3 مللي – 4 مللي)": "Use with needles 3 to 4 mm", "بكر كروشيه قطن مصري 100% ثلاث طبقات": "100% Egyptian cotton crochet spools, 3-ply", "مسك الخيط أسمك من الكوتن بارليه وأقل مسكاً من الكروشيه (بلس و سوبر بلس)": "Thicker than pearl cotton and finer than Cottonish (Plus and Super Plus)", "وزن البكرة (50) جرام": "50 g per spool", "طول الخيط بالبكرة (230) متر": "230 m of thread per spool", "تستخدم معه إبر مقاس (1 مللي – 2.5 مللي)": "Use with needles 1 to 2.5 mm", "شلات 100% أكريليك": "100% acrylic skeins", "طول الخيط بالشلة (180) متر": "180 m of thread per skein", "تستخدم معه إبرة كروشيه (3.5 مللي – 5 مللي)": "Crochet hook 3.5 to 5 mm", "إبرة تطريز يدوي (4 مللي – 6 مللي)": "Hand-embroidery needle 4 to 6 mm", "شلات كتان مصري 100%": "100% Egyptian linen skeins", "مكرمية قطن مصري 100%": "100% Egyptian cotton macrame", "يوجد منها أربعة مقاسات (2-3-4-5) مللي": "Four sizes: 2, 3, 4 and 5 mm", "كما يوجد منها نوعين: مكرمية مبرومة ومكرمية محلولة": "Two types: twisted and untwisted macrame", "منها الخام والمصبوغة بألوان زاهية ثابتة لا تتغير": "Raw, or dyed in vivid colorfast shades", "بوليستر 100%": "100% polyester", "مصبوغة بألوان زاهية ثابتة لا تتغير": "Dyed in vivid colorfast shades", "خيط خياطة من البوليستر المغزول 100%": "100% spun polyester sewing thread", "متوفر بأكثر من 300 لون": "Available in more than 300 colors", "جميع مراحل الإنتاج تتم في مصنعنا": "Every production stage is done in our own factory", "يتم إنتاجه بتقنيات تضمن سرعة عمل عالية": "Produced with techniques that ensure high working speed", "خيوط أرقام (2/60 - 3/20 - 2/20 - 2/40)": "Thread counts 2/60, 3/20, 2/20 and 2/40", "5000 متر - 3000 متر": "3000 m and 5000 m", "يمكن عمل أي بكر بأي مقاسات مطلوبة": "Spools can be made in any size on request", "علب بها 12 بكرة (البكرة 500 متر)": "Boxes of 12 spools (500 m each)"});
  Object.assign(D, {'السعر':'Price','تصفّح المنتجات':'Browse products','كلّمنا على واتساب':'Chat on WhatsApp','شحن لكل المحافظات — المبلغ لا يشمل الشحن، وتتواصل معك شركة الشحن لتحديده. الدفع بفودافون كاش أو بإنستا باي.':'Shipping to all governorates — the total excludes shipping; the shipping company will confirm it. Pay by Vodafone Cash or InstaPay.','سعر الجملة تلقائياً':'Automatic wholesale pricing','لا توجد منتجات مطابقة':'No matching products','مسح البحث والفلاتر':'Clear search & filters','تفاصيل المنتج والمواصفات':'Product details & specs','اختر لوناً أولاً':'Pick a color first','حدّد الكمية أولاً':'Set the quantity first','دوس على أي لون فوق عشان تفعّل زرار الإضافة':'Tap a color above to enable the add button','جارٍ تحميل المتجر…':'Loading the store…','ابحث عن منتج أو كود لون…':'Search a product or color code…','ابحث بكود اللون أو اسمه… مثال: W001':'Search by color code or name… e.g. W001','أبيض':'White','مساعد برايت':'Bright assistant'});
  var GOV = {'القاهرة':'Cairo','الجيزة':'Giza','الإسكندرية':'Alexandria','القليوبية':'Qalyubia','الغربية':'Gharbia','الدقهلية':'Dakahlia','الشرقية':'Sharqia','المنوفية':'Monufia','كفر الشيخ':'Kafr El Sheikh','البحيرة':'Beheira','دمياط':'Damietta','بورسعيد':'Port Said','الإسماعيلية':'Ismailia','السويس':'Suez','الفيوم':'Fayoum','بني سويف':'Beni Suef','المنيا':'Minya','أسيوط':'Assiut','سوهاج':'Sohag','قنا':'Qena','الأقصر':'Luxor','أسوان':'Aswan','مطروح':'Matrouh','البحر الأحمر':'Red Sea','الوادي الجديد':'New Valley','شمال سيناء':'North Sinai','جنوب سيناء':'South Sinai'};
  for (var g in GOV) D[g] = GOV[g];

  var RX = [
    [/^نصف جملة (.+?) · جملة (.+)$/, function (m, a, b) { var c = function (v) { return v.replace(/\s?ج\.م/, ' EGP').trim(); }; return 'Half-wholesale ' + c(a) + ' · Wholesale ' + c(b); }],
    [/^أقل من (\d+) (.+)$/, function (m, n, u) { return 'Under ' + n + ' ' + tr(u); }], [/^من (\d+) إلى (\d+) (.+)$/, function (m, a, b, u) { return a + ' to ' + b + ' ' + tr(u); }], [/^من (\d+) فأكثر (.+)$/, function (m, n, u) { return n + '+ ' + tr(u); }],
    [/^(.+) — (\d+) (?:ج\.م|EGP)$/, function (m, g, f) { return tr(g) + ' — ' + f + ' EGP'; }], [/^(.+) \+ الشحن$/, '$1 + shipping'], [/^\(سعر (القطاعي|نصف الجملة|الجملة)\)$/, function (m, k) { return '(' + tr(k === 'القطاعي' ? 'قطاعي' : k === 'الجملة' ? 'جملة' : 'نصف جملة').toLowerCase() + ' price)'; }],
    [/^(\d+) (\S+) × (.+) \(سعر (القطاعي|نصف الجملة|الجملة)\)$/, function (m, n, u, p, k) { return n + ' ' + tr(u) + ' × ' + p + ' (' + (k === 'القطاعي' ? 'retail' : k === 'الجملة' ? 'wholesale' : 'half-wholesale') + ' price)'; }],
    [/^من (\d+)$/, 'From $1'], [/^من (\d+) وحدة$/, 'From $1 units'], [/^أقل من (\d+)$/, 'Under $1'], [/^(\d+) فأكثر$/, '$1 or more'], [/^(\d+) منتج$/, '$1 products'], [/^(\d+) منتجات$/, '$1 products'], [/^(\d+) لون$/, '$1 colors'], [/^(\d+) ألوان$/, '$1 colors'], [/^(\d+) لون \(أول 48\)$/, '$1 colors (first 48)'],
    [/^السلة \((\d+)\)$/, 'Cart ($1)'], [/^طلب #(\d+)$/, 'Order #$1'], [/^رقم الطلب #?(\d+)$/, 'Order number #$1'],
    [/^نصف جملة من (\d+)، جملة من (\d+)$/, 'Half-wholesale from $1, wholesale from $2'],
    [/^الكمية \((.+)\)$/, 'Quantity ($1)'],
    [/^(\d+) ([^\s×]+) × (.+)$/, function (m, n, u, p) { return n + ' ' + tr(u) + ' × ' + p; }],
    [/^أضف (\d+) (.*) لتحصل على سعر (نصف الجملة|الجملة)\s*(.*)$/, function (m, n, u, k, r) { return 'Add ' + n + ' ' + tr(u) + ' to get the ' + (k === 'الجملة' ? 'wholesale' : 'half-wholesale') + ' price ' + r; }],
    [/^ (.+) ?لتحصل على شحن مجاني$/, 'for free shipping'],
    [/^أحتاج كام (.+)\؟$/, function (m, u) { return 'How many ' + tr(u) + ' do I need?'; }],
    [/^اكتب عدد الأمتار اللي الباترون طالبها، و(.+) فيها ([\d.]+) متر\.$/, function (m, u, n) { return 'Enter the meters your pattern needs; one ' + tr(u) + ' has ' + n + ' m.'; }],
    [/^محتاج حوالي (\d+) (.+)$/, function (m, n, u) { return 'You need about ' + n + ' ' + tr(u); }]
  ];
  var SUF = [['لون واحد', 'single color'], ['متعدد الدرجات', 'multi-shade'], ['جنجاه', 'ginga (variegated)'], ['بالكيلو', 'per kg'], ['ألوان', 'colors'], ['أبيض', 'white'], ['خام مبروم', 'raw, twisted'], ['خام محلول', 'raw, untwisted'], ['ألوان مبروم', 'colors, twisted'], ['ألوان محلول', 'colors, untwisted'], ['خام', 'raw']];
  var TOK = [['قطن مصري طويل التيلة 100%', '100% long-staple Egyptian cotton'], ['قطن مصري 100%', '100% Egyptian cotton'], ['كتان مصري 100%', '100% Egyptian linen'], ['أكريليك 100%', '100% acrylic'], ['بوليستر مغزول 100%', '100% spun polyester'], ['بوليستر 100%', '100% polyester'],
    ['طبقتين', '2-ply'], ['أربعة طبقات', '4-ply'], ['ثلاث طبقات', '3-ply'], ['4 طبقات', '4-ply'], ['3 طبقات', '3-ply'], ['محرر مرتين', 'double gassed'], ['محرر', 'gassed'], ['بكرات في العلبة', 'spools per box'], ['بكرة في العلبة', 'spool per box'], ['بكرات', 'spools'], ['شلة في العلبة', 'skeins per box'], ['ألوان متدرجة', 'multi-shade colors'], ['ألوان ثابتة', 'colorfast'], ['مصبوغ', 'dyed'], ['خام', 'raw'], ['سعر موحد', 'One price'],
    ['إبر', 'needles'], ['مم', 'mm'], ['في العلبة', 'per box'], ['أدق من برايت الأساسية', 'finer than standard Bright'], ['أسمك درجة', 'one grade thicker'],['الشحن يُحسب حسب المحافظة قبل تأكيد الطلب.', 'Shipping is calculated by governorate before you confirm the order.'], ['100 جم للشلة (يُباع بالكيلو)', '100 g per skein (sold by the kg)'], ['يُباع بالكيلو', 'Sold by the kg'],
    ['أكثر من', 'over'], ['للبكرة', 'per spool'], ['للشلة', 'per skein'], ['متر', 'm'], ['لون', 'colors'], ['برايت للخيوط', 'Bright Yarns'], ['/ علبة', '/ box'], ['/ شلة', '/ skein'], ['/ بكرة', '/ spool'], ['/ كيلو', '/ kg'], ['/ كون', '/ cone'], [' — سعر موحد', ' — one price'], ['سعر موحد', 'One price']];
  function lat(s) { return s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); }); }
  function tr(s) { return D[s] || s; }
  function prodName(s) {
    var P = (window.BR && window.BR.products) || [];
    for (var i = 0; i < P.length; i++) if (P[i].name === s && P[i].name_en) {
      var parts = s.split(' - '), suf = parts.length > 1 ? parts[parts.length - 1].trim() : '';
      var e = P[i].name_en; for (var k = 0; k < SUF.length; k++) if (suf === SUF[k][0] || suf.indexOf(SUF[k][0]) === 0 && suf.length <= SUF[k][0].length) { return e + ' (' + SUF[k][1] + ')'; }
      return e;
    }
    return null;
  }
  function conv(t) {
    var s = t.replace(/\s+/g, ' ').trim(); if (!s || !/[\u0600-\u06FF]/.test(s)) return t;
    var r = D[s] || prodName(s); if (!r) { for (var i = 0; i < RX.length; i++) if (RX[i][0].test(s)) { r = s.replace(RX[i][0], RX[i][1]); break; } }
    if (!r && s.indexOf('ج.م') > -1) r = s.replace(/\s?ج\.م/, ' EGP');
    if (!r) { var m = s.match(/^(.+?) — (\d+) لون$/); if (m) r = (D[m[1]] || m[1]) + ' — ' + m[2] + ' colors'; }
    if (!r) { var x = s, ch = false; if (/جم(?![\u0621-\u064A])/.test(x)) { x = x.replace(/جم(?![\u0621-\u064A])/g, 'g'); ch = true; } TOK.forEach(function (k) { if (x.indexOf(k[0]) > -1) { x = x.split(k[0]).join(k[1]); ch = true; } }); if (ch) r = x.replace(/\s*•\s*/g, ' • '); }
    if (r) r = lat(r).replace(/،/g, ','); else if (/[\u0660-\u0669]/.test(s) && !/[\u0621-\u064A]/.test(s)) r = lat(s);
    if (!r) return t;
    return t.replace(s, r);
  }
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'value'];
  function walk(n) {
    if (n.nodeType === 3) { var v = conv(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
    if (n.closest && n.closest('.admin,#abody,.adm')) return;
    ATTRS.forEach(function (a) { if (n.hasAttribute && n.hasAttribute(a) && (a !== 'value' || n.tagName === 'BUTTON' || n.type === 'submit')) { var o = n.getAttribute(a), v = conv(o); if (v !== o) n.setAttribute(a, v); } });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  var busy = false;
  function run(root) { if (busy) return; busy = true; try { walk(root); } finally { busy = false; } }
  document.title = conv(document.title);
  var mo = new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') run(m.target); else m.addedNodes.forEach(run); }); });
  function start() { run(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); var l = document.getElementById('langtxt'); if (l) l.textContent = 'عربي'; }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
