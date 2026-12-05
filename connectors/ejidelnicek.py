"""Read the public e-Jídelníček menu without a diner's account."""
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from zoneinfo import ZoneInfo
from datetime import datetime

from connectors.strava import MenuError

HOST = 'https://php2.e-jidelnicek.cz/menu/'
MAX_BYTES = 2_000_000
DAY = re.compile(r'(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})')


def source_url(canteen):
    if not isinstance(canteen, str) or not re.fullmatch(r'[0-9]{4,6}', canteen):
        raise MenuError('Číslo jídelny e-Jídelníčku musí mít 4 až 6 číslic.')
    return HOST + '?' + urlencode({'canteenNumber': canteen})


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class MenuParser(HTMLParser):
    """Extract only menu fields; ignore navigation, ordering codes and account links."""
    FIELDS = {
        ('h1', 'menu-title'): 'title',
        ('h2', 'menu-day'): 'day',
        ('h3', 'diet-name'): 'diet',
        ('span', 'label-primary'): 'label',
        ('dd', 'menu-name'): 'meal',
        ('dd', 'allergens-item'): 'allergens',
    }

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ''
        self.days = {}
        self.day = self.diet = self.label = ''
        self.capture = None
        self.depth = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if self.capture:
            self.depth += 1
            return
        classes = dict(attrs).get('class', '').split()
        for (expected_tag, expected_class), field in self.FIELDS.items():
            if tag == expected_tag and expected_class in classes:
                self.capture = field
                self.depth = 1
                self.parts = []
                break

    def handle_endtag(self, tag):
        if not self.capture:
            return
        self.depth -= 1
        if self.depth:
            return
        value = ' '.join(' '.join(self.parts).split())
        field = self.capture
        self.capture = None
        if field == 'title':
            self.title = value
        elif field == 'day':
            match = DAY.search(value)
            try:
                self.day = date(int(match[3]), int(match[2]), int(match[1])).isoformat() if match else ''
            except ValueError:
                self.day = ''
            self.diet = self.label = ''
        elif field == 'diet':
            self.diet = value
            self.label = ''
        elif field == 'label':
            self.label = value
        elif field == 'meal' and self.day and value:
            if self.label == 'Polévka':
                group = 'Polévka'
            elif self.diet == 'Oběd' and re.fullmatch(r'Menu\s*\d+', self.label, re.I):
                group = 'Oběd ' + self.label.split()[-1]
            else:
                group = ' · '.join(filter(None, (self.diet, self.label))) or 'Jídlo'
            self.days.setdefault(self.day, []).append({
                'name': value, 'group': group, 'allergens': '',
            })
        elif field == 'allergens' and self.day and self.days.get(self.day):
            self.days[self.day][-1]['allergens'] = value

    def handle_data(self, data):
        if self.capture:
            self.parts.append(data)


def parse_menu(content):
    if len(content) > MAX_BYTES:
        raise MenuError('Jídelníček je příliš velký.')
    parser = MenuParser()
    parser.feed(content.decode('utf-8', 'replace'))
    if not parser.title or not parser.days and 'menu-day' not in content.decode('utf-8', 'replace'):
        raise MenuError('Služba neposlala veřejný jídelníček zvolené jídelny.')
    return [{'date': day, 'meals': meals} for day, meals in sorted(parser.days.items()) if meals]


def fetch_week(canteen, start):
    url = source_url(canteen) + '&' + urlencode({'from_date': start.isoformat()})
    opener = build_opener(ProxyHandler({}), NoRedirect())
    try:
        with opener.open(Request(url, headers={
            'User-Agent': 'EduvizeMenu/1.0',
            'Accept': 'text/html',
        }), timeout=6) as response:
            if response.status != 200 or response.headers.get_content_type() != 'text/html':
                raise MenuError('e-Jídelníček nyní neposkytuje veřejný jídelníček.')
            content = response.read(MAX_BYTES + 1)
        return parse_menu(content)
    except (HTTPError, URLError, TimeoutError, OSError) as error:
        raise MenuError('e-Jídelníček je nyní nedostupný. Zkuste načtení později.') from error


class EJidelnicekConnector:
    id = 'ejidelnicek'
    name = 'e-Jídelníček'

    def fetch(self, canteen):
        source = source_url(canteen)
        today = datetime.now(ZoneInfo('Europe/Prague')).date()
        with ThreadPoolExecutor(max_workers=2) as executor:
            weeks = list(executor.map(lambda start: fetch_week(canteen, start), (today, today + timedelta(days=7))))
        days = {}
        for week in weeks:
            for record in week:
                days[record['date']] = record['meals']
        return {
            'provider': self.id,
            'canteen': canteen,
            'source': source,
            'days': [{'date': day, 'meals': meals} for day, meals in sorted(days.items())],
        }
