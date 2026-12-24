import type {Lang} from './understand.ts'
import {langs} from './understand.ts'
const copy={
  CUSTOMER_NOT_REACHABLE:['We couldn’t reach you. When can we try delivery again?', 'Aapse contact nahi hua. Delivery phir kab karein?', 'आपसे संपर्क नहीं हो पाया। दोबारा डिलीवरी कब करें?', 'உங்களைத் தொடர்பு கொள்ள முடியவில்லை. மீண்டும் எப்போது வரலாம்?'],
  ADDRESS_ISSUE:['We couldn’t find your address. Send your house number and street, landmark and PIN.', 'Pata nahi mila. House number aur gali, landmark aur pincode bhejein.', 'पता नहीं मिला। मकान नंबर और गली, लैंडमार्क और पिन कोड भेजें।','முகவரி கிடைக்கவில்லை. வீட்டு எண், தெரு, அருகிலுள்ள அடையாளம், அஞ்சல் குறியீட்டை அனுப்பவும்.'],
  CUSTOMER_REFUSED:['The parcel was declined. Would you like another delivery or a return?', 'Parcel refuse hua tha. Dobara bhejein ya wapas karein?', 'पार्सल लेने से मना किया गया था। फिर भेजें या वापस करें?', 'பார்சல் மறுக்கப்பட்டது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?'],
  COD_NOT_READY:['Cash wasn’t ready. Would you like to pay online or choose another delivery time?', 'Cash ready nahi tha. Online pay karenge ya doosra time chahiye?', 'नकद तैयार नहीं था। ऑनलाइन भुगतान करेंगे या दूसरा समय चुनेंगे?', 'பணம் தயாராக இல்லை. ஆன்லைனில் செலுத்தவா அல்லது வேறு நேரம் வேண்டுமா?'],
  FUTURE_DELIVERY_REQUESTED:['You requested a later delivery. Which day and slot suit you?', 'Aapne baad mein delivery maangi. Kaunsa din aur time theek hai?', 'आपने बाद में डिलीवरी मांगी थी। कौन सा दिन और समय ठीक रहेगा?', 'பிறகு வரச் சொன்னீர்கள். எந்த நாள், எந்த நேரம் வசதி?'],
  received:['Got it —','Mil gaya —','मिल गया —','பெற்றுக்கொண்டோம் —'],
  pleaseSend:['Please send your','Kripya ye bhejein —','कृपया ये भेजें —','தயவுசெய்து அனுப்பவும் —'],
  houseStreet:['house number and street','makaan number aur gali','मकान नंबर और गली','வீட்டு எண் மற்றும் தெரு'],
  house:['house number','makaan number','मकान नंबर','வீட்டு எண்'],
  street:['street','gali','गली','தெரு'],
  place:['landmark','landmark','लैंडमार्क','அருகிலுள்ள அடையாளம்'],
  city:['city','shehar','शहर','நகரம்'],
  postal:['PIN','PIN','पिन कोड','அஞ்சல் குறியீடு'],
  onlySlot:['Morning, afternoon or evening?','Subah, dopahar ya shaam?','सुबह, दोपहर या शाम?','காலை, மதியம் அல்லது மாலை?'],
  defer:['We can try delivery on one of these days.','In dinon mein delivery phir kar sakte hain.','इन दिनों में दोबारा डिलीवरी कर सकते हैं।','இந்த நாட்களில் மீண்டும் வரலாம்.'],
  booked:['Delivery was already booked. Our team will review your change.','Delivery book ho chuki hai. Team aapka badlav check karegi.','डिलीवरी तय हो चुकी है। हमारी टीम बदलाव की जाँच करेगी।','டெலிவரி பதிவு செய்யப்பட்டது. மாற்றம் குறித்து எங்கள் குழு சரிபார்க்கும்.'],
  format:['Please send a six-digit PIN.','Chhah digit ka PIN bhejein.','छह अंकों का पिन भेजें।','ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.'],
  lookup:['We couldn’t check coverage. Our team will help.','PIN check nahi ho saka. Team madad karegi.','पिन की जाँच नहीं हो सकी। हमारी टीम मदद करेगी।','சேவையைச் சரிபார்க்க முடியவில்லை. எங்கள் குழு உதவும்.'],
  pinDesk:['Sorry, neither PIN worked. Our team will help with the address.','Maaf karein, dono PIN kaam nahi aaye. Team madad karegi.','क्षमा करें, दोनों पिन स्वीकार नहीं हुए। हमारी टीम मदद करेगी।','மன்னிக்கவும், இரண்டு குறியீடுகளும் ஏற்கப்படவில்லை. எங்கள் குழு உதவும்.'],
  slot:['Choose a date and morning, afternoon or evening','Date aur subah, dopahar ya shaam chunein','दिन और सुबह, दोपहर या शाम चुनें','நாள் மற்றும் காலை, மதியம் அல்லது மாலை தேர்ந்தெடுக்கவும்'],
  morning:['morning','subah','सुबह','காலை'],afternoon:['afternoon','dopahar','दोपहर','மதியம்'],evening:['evening','shaam','शाम','மாலை'],
  pin:['That PIN is outside our coverage. Please send another PIN.','Yeh PIN serviceable nahi hai. Doosra PIN bhejein.','इस पिन पर सेवा नहीं है। दूसरा पिन भेजें।','இந்த அஞ்சல் குறியீட்டில் சேவை இல்லை. வேறு குறியீடு அனுப்பவும்.'],
  confirm:['Confirm this change? Reply yes or send a correction.','Confirm karein? Haan bolein ya correction bhejein.','पुष्टि करें? हाँ लिखें या सुधार भेजें।','உறுதி செய்யவா? ஆம் அல்லது திருத்தம் அனுப்பவும்.'],
  reattempt:['Retry delivery','Phir delivery','दोबारा डिलीवरी','மீண்டும் டெலிவரி'],
  address:['New address','Naya pata','नया पता','புதிய முகவரி'],
  'payment-mode':['Request a prepaid link','Online payment link mangayein','ऑनलाइन भुगतान लिंक मंगाएं','ஆன்லைன் கட்டண இணைப்பைக் கோரவும்'],
  rto:['Return this shipment to the sender','Parcel sender ko wapas karein','पार्सल भेजने वाले को वापस करें','பார்சலை அனுப்பியவருக்குத் திருப்பி அனுப்பவும்'],
  'opt-out':['Messages stopped.','Messages band kar diye.','संदेश बंद कर दिए गए हैं।','செய்திகள் நிறுத்தப்பட்டன.'],
  done:['Confirmed. Thank you.','Confirm ho gaya. Dhanyavaad.','पुष्टि हो गई। धन्यवाद।','உறுதி செய்யப்பட்டது. நன்றி.'],
  link:['Payment link requested. Payment is pending.','Payment link manga liya. Payment baaki hai.','भुगतान लिंक मांगा गया है। भुगतान बाकी है।','கட்டண இணைப்பு கோரப்பட்டது. பணம் இன்னும் செலுத்தப்படவில்லை.'],
  check:['Our team is checking this.','Team check kar rahi hai.','हमारी टीम जाँच कर रही है।','எங்கள் குழு சரிபார்க்கிறது.'],
  bye:['We’ll end the chat here. Thank you.','Chat yahin band karte hain. Dhanyavaad.','बातचीत यहीं समाप्त करते हैं। धन्यवाद।','உரையாடலை இங்கே முடிக்கிறோம். நன்றி.'],
  redirect:['I can help with delivery time, address or online payment.','Delivery time, pata ya online payment mein madad kar sakte hain.','डिलीवरी समय, पता या ऑनलाइन भुगतान में मदद कर सकते हैं।','டெலிவரி நேரம், முகவரி அல்லது ஆன்லைன் கட்டணத்தில் உதவலாம்.'],
  no_promise:['I can’t offer that.','Yeh offer nahi kar sakte.','यह सुविधा नहीं दे सकते।','அதை வழங்க முடியாது.'],
  reminder:['Still need help with your parcel?','Parcel ke liye abhi bhi madad chahiye?','पार्सल के लिए अभी भी मदद चाहिए?','பார்சலுக்கு இன்னும் உதவி தேவையா?']
}
export function say(k:string,l:Lang){
  return (Object.hasOwn(copy,k)?copy[k as keyof typeof copy]:copy.redirect)[langs.indexOf(l)]
}
