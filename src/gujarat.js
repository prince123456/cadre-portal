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
export const MAIN_TYPE = { gu: 'નિવાસી અધિક કલેક્ટર', en: 'Resident Additional Collector' };
// દરેક જિલ્લામાં એક જ જગ્યા હોય તેવાં પદ. "જિલ્લાવાર મુખ્ય જગ્યાઓ" રિપોર્ટ આ જ પદથી બને છે.
export const SINGLE_TYPES = [[MAIN_TYPE.gu, MAIN_TYPE.en], ['નિયામક (જિ.ગ્રા.વિ.એ.)', 'Director (DRDA)'], ['પ્રાયોજના વહીવટદાર (આદિજાતિ પેટા યોજના)', 'Project Administrator (TASP)']];
export const TYPES = [['અધિક કલેક્ટર', 'Additional Collector'], ['અધિક કલેક્ટર (સિંચાઈ)', 'Additional Collector (Irrigation)'], ['અધિક કલેક્ટર (નર્મદા)', 'Additional Collector (Narmada)'], ['નિયામક', 'Director'], ['અધિક નિયામક', 'Additional Director'], ['સંયુક્ત નિયામક', 'Joint Director'], ['નાયબ નિયામક', 'Deputy Director'],
  ['સંયુક્ત કમિશનર', 'Joint Commissioner'], ['નાયબ કમિશનર', 'Deputy Commissioner'], ['નાયબ મ્યુનિસિપલ કમિશનર', 'Deputy Municipal Commissioner'], ['અધિક જિલ્લા ચૂંટણી અધિકારી', 'Additional District Election Officer'], ['પ્રાદેશિક વાહનવ્યવહાર અધિકારી', 'Regional Transport Officer'],
  ['સચિવ', 'Secretary'], ['સભ્ય સચિવ', 'Member Secretary'], ['સંયુક્ત સચિવ', 'Joint Secretary'], ['નાયબ સચિવ', 'Deputy Secretary'], ['અંગત સચિવ', 'Personal Secretary'], ['ખાસ ફરજ પરના અધિકારી', 'Officer on Special Duty'], ['મુખ્ય કારોબારી અધિકારી', 'Chief Executive Officer'], ['મુખ્ય વહીવટી અધિકારી', 'Chief Administrative Officer'], ['કારોબારી અધિકારી', 'Executive Officer'],
  ['મેનેજિંગ ડિરેક્ટર', 'Managing Director'], ['જોઇન્ટ મેનેજિંગ ડિરેક્ટર', 'Joint Managing Director'], ['એક્ઝિક્યુટિવ ડિરેક્ટર', 'Executive Director'], ['જનરલ મેનેજર', 'General Manager'], ['અધિક નોંધણી સર નિરીક્ષક', 'Additional Inspector General of Registration'], ['નાયબ વિકાસ કમિશનર', 'Deputy Development Commissioner'], ['નાયબ નિયંત્રક', 'Deputy Controller'], ['રજિસ્ટ્રાર', 'Registrar']];
export const CADRES = [['ગુ.વ.સે. (એપેક્ષ સ્કેલ)', 'GAS (Apex Scale)'], ['ગુ.વ.સે. (સિલેક્શન સ્કેલ)', 'GAS (Selection Scale)'], ['ગુ.વ.સે. (સિનિયર સ્કેલ)', 'GAS (Senior Scale)'], ['ગુ.વ.સે. (જુનિયર સ્કેલ)', 'GAS (Junior Scale)'], ['આઈ.એ.એસ.', 'IAS']];
export const DEPARTMENTS = [['મહેસૂલ વિભાગ', 'Revenue Department'], ['પંચાયત, ગ્રામ ગૃહનિર્માણ અને ગ્રામ વિકાસ વિભાગ', 'Panchayat, Rural Housing & Rural Development Department'], ['શહેરી વિકાસ અને શહેરી ગૃહનિર્માણ વિભાગ', 'Urban Development & Urban Housing Department'], ['શિક્ષણ વિભાગ', 'Education Department'], ['સામાન્ય વહીવટ વિભાગ', 'General Administration Department'],
  ['ઉદ્યોગ અને ખાણ વિભાગ', 'Industries & Mines Department'], ['સામાજિક ન્યાય અને અધિકારિતા વિભાગ', 'Social Justice & Empowerment Department'], ['નાણા વિભાગ', 'Finance Department'], ['મહિલા અને બાળ વિકાસ વિભાગ', 'Women & Child Development Department'], ['ઊર્જા અને પેટ્રોકેમિકલ્સ વિભાગ', 'Energy & Petrochemical Department'], ['રમતગમત, યુવા અને સાંસ્કૃતિક પ્રવૃત્તિઓ વિભાગ', 'Sports, Youth and Cultural Activities Department'], ['કાયદા વિભાગ', 'Legal Department'],
  ['નર્મદા, જળસંપત્તિ, પાણી પુરવઠા અને કલ્પસર વિભાગ', 'Narmada, Water Resources, Water Supply & Kalpasar Department'], ['અન્ન, નાગરિક પુરવઠા અને ગ્રાહક બાબતોનો વિભાગ', 'Food, Civil Supplies and Consumer Affairs Department'], ['બંદરો અને વાહનવ્યવહાર વિભાગ', 'Ports & Transport Department'], ['આદિજાતિ વિકાસ વિભાગ', 'Tribal Development Department'], ['આરોગ્ય અને પરિવાર કલ્યાણ વિભાગ', 'Health & Family Welfare Department'], ['શ્રમ, કૌશલ્ય વિકાસ અને રોજગાર વિભાગ', 'Labour, Skill Development & Employment Department']];
export const POST_TYPES = [['કેડર', 'CADRE'], ['એક્સ-કેડર', 'EX-CADRE']];

// વારંવાર વપરાતાં પદ અને તેમની કચેરી. નવી જગ્યાઓ ગોઠવતી વખતે સૂચન તરીકે દેખાય છે; એડમિન બદલી શકે.
export const STANDARD = {
  main: [MAIN_TYPE.gu, MAIN_TYPE.en, 'કલેક્ટર કચેરી', 'Collector Office'],
  drda: [SINGLE_TYPES[1][0], SINGLE_TYPES[1][1], 'જિલ્લા ગ્રામ વિકાસ એજન્સી', 'District Rural Development Agency (DRDA)'],
  tasp: [SINGLE_TYPES[2][0], SINGLE_TYPES[2][1], 'આદિજાતિ પેટા યોજના કચેરી', 'Tribal Area Sub Plan'],
  dev: ['નાયબ જિલ્લા વિકાસ અધિકારી', 'Deputy District Development Officer', 'જિલ્લા પંચાયત કચેરી', 'District Panchayat Office'],
  sec: ['નાયબ સચિવ', 'Deputy Secretary', 'સચિવાલય', 'Secretariat'],
  dir: ['સંયુક્ત નિયામક', 'Joint Director', 'નિયામક કચેરી', 'Directorate'],
  mun: ['નાયબ મ્યુનિસિપલ કમિશનર', 'Deputy Municipal Commissioner', 'મહાનગરપાલિકા', 'Municipal Corporation'],
};
