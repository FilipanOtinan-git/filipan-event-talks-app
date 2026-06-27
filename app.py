import time
import re
import logging
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Global cache for release notes
cache = {
    "data": None,
    "last_fetched": 0,
    "ttl": 300  # 5 minutes cache TTL
}

def parse_feed_content(xml_content):
    """
    Parses the BigQuery Release Notes Atom feed XML and processes
    the HTML content into structured sub-updates.
    """
    root = ET.fromstring(xml_content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    for entry_node in root.findall('atom:entry', ns):
        # Extract metadata
        date_str = ""
        title_node = entry_node.find('atom:title', ns)
        if title_node is not None and title_node.text:
            date_str = title_node.text.strip()
            
        updated_str = ""
        updated_node = entry_node.find('atom:updated', ns)
        if updated_node is not None and updated_node.text:
            updated_str = updated_node.text.strip()
            
        id_str = ""
        id_node = entry_node.find('atom:id', ns)
        if id_node is not None and id_node.text:
            id_str = id_node.text.strip()
            
        link_node = entry_node.find('atom:link', ns)
        link_str = link_node.attrib.get('href', '') if link_node is not None else ''
        
        content_node = entry_node.find('atom:content', ns)
        content_html = content_node.text if content_node is not None else ''
        
        # Parse the HTML content to break down updates by type
        soup = BeautifulSoup(content_html, 'html.parser')
        
        sub_updates = []
        current_type = "General"
        current_elements = []
        
        def elements_to_html(elems):
            return "".join(str(e) for e in elems).strip()
            
        def elements_to_text(elems):
            temp_soup = BeautifulSoup("".join(str(e) for e in elems), 'html.parser')
            text = temp_soup.get_text()
            # Clean up white space, replace double line breaks, etc.
            text = re.sub(r'\s+', ' ', text).strip()
            return text
        
        for child in soup.contents:
            # Check if this child is a header indicating type of change
            if child.name in ['h3', 'h4', 'h2']:
                if current_elements:
                    sub_updates.append({
                        'type': current_type,
                        'content_html': elements_to_html(current_elements),
                        'content_text': elements_to_text(current_elements)
                    })
                    current_elements = []
                current_type = child.get_text().strip()
            else:
                current_elements.append(child)
                
        # Append the last block
        if current_elements:
            sub_updates.append({
                'type': current_type,
                'content_html': elements_to_html(current_elements),
                'content_text': elements_to_text(current_elements)
            })
            
        # Fallback if no subheaders parsed
        if not sub_updates:
            sub_updates.append({
                'type': "General",
                'content_html': content_html,
                'content_text': soup.get_text().strip()
            })
            
        entries.append({
            'date': date_str,
            'updated': updated_str,
            'id': id_str,
            'link': link_str,
            'sub_updates': sub_updates
        })
        
    return entries

def get_release_notes(force_refresh=False):
    """
    Fetches release notes from the feed with a caching layer.
    """
    current_time = time.time()
    
    # Return cache if valid and not forcing a refresh
    if cache["data"] is not None and not force_refresh:
        if current_time - cache["last_fetched"] < cache["ttl"]:
            logger.info("Returning release notes from cache")
            return cache["data"], False
            
    logger.info("Fetching release notes from remote feed")
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    
    try:
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        parsed_entries = parse_feed_content(response.content)
        
        # Update cache
        cache["data"] = parsed_entries
        cache["last_fetched"] = current_time
        return parsed_entries, True
        
    except Exception as e:
        logger.error(f"Error fetching release notes: {str(e)}")
        # If fetch fails but we have old cached data, return it with a warning
        if cache["data"] is not None:
            logger.warning("Fetch failed, returning stale cached data")
            return cache["data"], False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data, fetched_fresh = get_release_notes(force_refresh=force_refresh)
        return jsonify({
            "status": "success",
            "source": "remote" if fetched_fresh else "cache",
            "last_fetched": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(cache["last_fetched"])),
            "data": data
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": f"Failed to retrieve release notes: {str(e)}"
        }), 500

if __name__ == '__main__':
    # Run server locally on port 5001
    app.run(host='0.0.0.0', port=5001, debug=True)
