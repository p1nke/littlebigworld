// Kindergartens and primary schools: the map often does not say the level, so names have to be read right, and never guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolLevel } from '../../src/engine/schools.js';
import { kindOf } from '../../src/engine/places.js';

const NL = { lat: 52.1, lon: 5.1 }, IE = { lat: 53.3, lon: -6.3 };
const CASES = {
  primary: ['Käpylän alakoulu', 'Kallion ala-asteen koulu', 'Vallilan ala-aste', 'Aleksis Kiven peruskoulu', 'Yhtenäiskoulu', 'Lågstadieskolan Zacharias', 'Björkskolan F-6', 'Eriksdals grundskola', 'Bolteløkka barneskole', 'Barne- og ungdomsskole Nord', 'Nørre Folkeskole',
    '56. Grundschule', 'Grund- und Mittelschule Aying', 'Volksschule Wien 3', 'Grundschule an der Universität', 'Primarschule Seefeld', 'Basisschool De Brug', 'O.B.S. De Toonladder', 'Lagere school Sint-Jan', "St Mary's Primary School", 'Oak Infant School', 'Hill Junior School', "Infants' School", 'Lincoln Elementary School', 'University Park Elementary', 'P.S. 321', 'Bay K-8 School', 'Gaelscoil Bharra', 'Ysgol Gynradd Aberaeron',
    'École élémentaire Jules Ferry', 'École primaire', 'École maternelle et élémentaire Buffon', 'Groupe scolaire Pasteur', 'Scuola Primaria Manzoni', 'Istituto Comprensivo Fermi', 'CEIP Cervantes', 'C.E.I.P. Miguel Hernández', 'Colegio de Educación Infantil y Primaria Goya', 'EB1/JI do Bairro', 'EMEF Paulo Freire', 'Szkoła Podstawowa nr 5', 'SP nr 12', 'ZŠ Botanická', 'Základní škola a mateřská škola', 'Osnovna škola Ivana Gorana', 'OŠ Vič', 'Osnovna šola Trnovo',
    'Általános Iskola', 'Școala Gimnazială Nr. 3', 'Tallinna 32. Põhikool', 'Rīgas 5. pamatskola', '5ο Δημοτικό Σχολείο', 'Atatürk İlkokulu', 'МБОУ СОШ № 12', 'Начальная школа № 3', 'Основно училище Васил Левски', 'مدرسة النور الابتدائية', 'בית ספר יסודי רמב"ם', '筑波大学附属小学校', '人民小学', '서울초등학교', 'Trường Tiểu học Kim Đồng'],
  kindergarten: ['Päiväkoti Kallio', 'Helsingin esikoulu', 'Förskolan Solen', 'Solbakken barnehage', 'Børnehaven Myretuen', 'Kita Sonnenschein', 'Kindergarten am Park', 'Kinderkrippe Mitte', 'Kinderdagverblijf Aap', 'Peuterspeelzaal Pip', 'Busy Bees Nursery', 'Sunny Preschool', 'École maternelle Prévert', "Scuola dell'infanzia Rodari", 'Escuela infantil Luna', 'Jardín de infancia', 'Przedszkole nr 4', 'Mateřská škola Pampeliška', 'MŠ Lipová', 'Napsugár Óvoda', 'Grădinița Nr. 1', 'Детский сад № 7', 'さくら幼稚園'],
  older: ['Ressun lukio', 'Kruununhaan yläasteen koulu', 'Goethe-Gymnasium', '125. Mittelschule', 'Kita High School', 'Martin Luther King Junior High School', 'St. Bonifatiuscollege', 'Collège Victor Hugo', 'Lycée Voltaire', 'IES Universidad Laboral', 'Liceum Ogólnokształcące', 'Oakwood Secondary School', 'High School of Music'],
  unknown: ['Kallion koulu', 'Pestalozzi-Schule', 'Vrije School Utrecht', 'École Jules Ferry', 'Escuela San Martín', 'Leipzig International School', 'Infant Jesus School', 'Robert-Koch-Schule', 'Colegio Alemán', undefined],
};
for (const [level, names] of Object.entries(CASES)) test(`names: ${level}`, () => { for (const name of names) assert.equal(schoolLevel({ amenity: 'school', name }), level, name); });

test('not for children', () => {
  for (const name of ['HTWK Maschinenbau/Energietechnik', 'Berufsschule Leipzig-Land', 'Volkshochschule Leipzig', 'Abendgymnasium', 'Musikschule Johann Sebastian Bach', 'Tanzschule Oller', 'Fahrschule Schmidt', 'Helsingin yliopisto', 'Helsingin musiikkiopisto', 'Autokoulu Symppis', 'Trafikskolan', 'Volksuniversiteit', 'Faculteit Recht', 'MBO Utrecht', 'City Driving School', 'School of Dance', 'Utrecht University', 'Auto-école du Centre', 'École de musique', 'Autoescuela Sol', 'Scuola di danza', 'Szkoła Podstawowa dla Dorosłych', 'Základní umělecká škola', 'Автошкола Старт', 'Музыкальная школа № 1', 'Alte Schule (geschlossen)']) assert.equal(schoolLevel({ amenity: 'school', name }), null, name);
  assert.equal(kindOf({ amenity: 'school', name: 'Musikschule' }), null);
});
test('tags about level, grades and ages', () => {
  const s = (tags) => schoolLevel({ amenity: 'school', name: 'X', ...tags });
  for (const [v, l] of [['1', 'primary'], ['0;1', 'primary'], ['1-3', 'primary'], ['1;2', 'primary'], ['0', 'kindergarten'], ['2', 'older'], ['2;3', 'older'], ['5', null]]) assert.equal(s({ 'isced:level': v }), l, v);
  for (const [v, l] of [['K-5', 'primary'], ['1-9', 'primary'], ['7-9', 'older'], ['PK', 'kindergarten'], ['9-12', 'older']]) assert.equal(s({ grades: v }), l, v);
  for (const [a, b, l] of [['4', '11', 'primary'], ['5', '7', 'primary'], ['3', '6', 'kindergarten'], ['11', '18', 'older'], ['4', '18', 'primary']]) assert.equal(s({ min_age: a, max_age: b }), l, a + '-' + b);
  assert.equal(s({ school: 'primary' }), 'primary'); assert.equal(s({ school: 'public' }), 'unknown'); assert.equal(s({ 'school:FR': 'maternelle' }), 'kindergarten'); assert.equal(s({ 'school:FR': 'collège' }), 'older');
});
test('short forms that mean different things in different countries', () => {
  assert.equal(schoolLevel({ amenity: 'school', name: 'CBS De Regenboog' }, NL), 'primary');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Naas CBS' }, IE), 'unknown');
  assert.equal(schoolLevel({ amenity: 'school', name: 'Scoil Mhuire N.S.' }, IE), 'primary');
});
test('a kindergarten stays one whatever school it is named after, also behind a private gate', () => {
  assert.equal(kindOf({ amenity: 'kindergarten', name: 'Hort an der 5. Grundschule', access: 'private' }), 'kindergarten');
  assert.equal(kindOf({ leisure: 'playground', access: 'private' }), null);
});
