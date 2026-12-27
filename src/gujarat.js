// ગુજરાતના 34 જિલ્લા: નામ, મુખ્ય મથક અને નકશા જેવી ગોઠવણીમાં સ્થાન (હરોળ,કૉલમ). સ્થાન ભૌગોલિક અંદાજ છે, સરહદ નથી.
export const DISTRICTS = [
  ['અમદાવાદ', 'Ahmedabad', 'અમદાવાદ', 'Ahmedabad', '3,5'], ['ગાંધીનગર', 'Gandhinagar', 'ગાંધીનગર', 'Gandhinagar', '3,6'],
  ['વાવ-થરાદ', 'Vav-Tharad', 'થરાદ', 'Tharad', '1,5'], ['બનાસકાંઠા', 'Banaskantha', 'પાલનપુર', 'Palanpur', '1,6'],
  ['કચ્છ', 'Kutch', 'ભુજ', 'Bhuj', '2,2'], ['પાટણ', 'Patan', 'પાટણ', 'Patan', '2,5'], ['મહેસાણા', 'Mehsana', 'મહેસાણા', 'Mehsana', '2,6'],
  ['સાબરકાંઠા', 'Sabarkantha', 'હિંમતનગર', 'Himatnagar', '2,7'], ['અરવલ્લી', 'Aravalli', 'મોડાસા', 'Modasa', '2,8'],
  ['મોરબી', 'Morbi', 'મોરબી', 'Morbi', '3,3'], ['સુરેન્દ્રનગર', 'Surendranagar', 'સુરેન્દ્રનગર', 'Surendranagar', '3,4'], ['ખેડા', 'Kheda', 'નડિયાદ', 'Nadiad', '3,7'],
  ['મહીસાગર', 'Mahisagar', 'લુણાવાડા', 'Lunawada', '3,8'], ['દાહોદ', 'Dahod', 'દાહોદ', 'Dahod', '3,9'],
  ['દેવભૂમિ દ્વારકા', 'Devbhumi Dwarka', 'ખંભાળિયા', 'Khambhalia', '4,1'], ['જામનગર', 'Jamnagar', 'જામનગર', 'Jamnagar', '4,2'], ['રાજકોટ', 'Rajkot', 'રાજકોટ', 'Rajkot', '4,3'],
  ['બોટાદ', 'Botad', 'બોટાદ', 'Botad', '4,4'], ['આણંદ', 'Anand', 'આણંદ', 'Anand', '4,6'], ['વડોદરા', 'Vadodara', 'વડોદરા', 'Vadodara', '4,7'],
  ['પંચમહાલ', 'Panchmahal', 'ગોધરા', 'Godhra', '4,8'], ['છોટાઉદેપુર', 'Chhota Udaipur', 'છોટાઉદેપુર', 'Chhota Udaipur', '4,9'],
  ['પોરબંદર', 'Porbandar', 'પોરબંદર', 'Porbandar', '5,1'], ['જૂનાગઢ', 'Junagadh', 'જૂનાગઢ', 'Junagadh', '5,2'], ['અમરેલી', 'Amreli', 'અમરેલી', 'Amreli', '5,3'],
  ['ભાવનગર', 'Bhavnagar', 'ભાવનગર', 'Bhavnagar', '5,4'], ['ભરૂચ', 'Bharuch', 'ભરૂચ', 'Bharuch', '5,7'], ['નર્મદા', 'Narmada', 'રાજપીપળા', 'Rajpipla', '5,8'],
  ['ગીર સોમનાથ', 'Gir Somnath', 'વેરાવળ', 'Veraval', '6,2'], ['સુરત', 'Surat', 'સુરત', 'Surat', '6,7'], ['તાપી', 'Tapi', 'વ્યારા', 'Vyara', '6,8'],
  ['નવસારી', 'Navsari', 'નવસારી', 'Navsari', '7,7'], ['ડાંગ', 'Dang', 'આહવા', 'Ahwa', '7,8'], ['વલસાડ', 'Valsad', 'વલસાડ', 'Valsad', '8,7'],
].map(([gu, en, hq, hq_en, tile]) => ({ gu, en, hq, hq_en, tile }));
export const MAIN_TYPE = { gu: 'અધિક કલેક્ટર', en: 'Additional Collector' };

// વારંવાર વપરાતાં પદ અને તેમની કચેરી. નવી જગ્યાઓ ગોઠવતી વખતે સૂચન તરીકે દેખાય છે; એડમિન બદલી શકે.
export const STANDARD = {
  main: [MAIN_TYPE.gu, MAIN_TYPE.en, 'કલેક્ટર કચેરી', 'Collector Office'],
  dev: ['નાયબ જિલ્લા વિકાસ અધિકારી', 'Deputy District Development Officer', 'જિલ્લા પંચાયત કચેરી', 'District Panchayat Office'],
  sec: ['નાયબ સચિવ', 'Deputy Secretary', 'સચિવાલય', 'Secretariat'],
  dir: ['સંયુક્ત નિયામક', 'Joint Director', 'નિયામક કચેરી', 'Directorate'],
  mun: ['નાયબ મ્યુનિસિપલ કમિશનર', 'Deputy Municipal Commissioner', 'મહાનગરપાલિકા', 'Municipal Corporation'],
};
