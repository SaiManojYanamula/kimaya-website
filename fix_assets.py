import os
import re
import urllib.request
import urllib.error
from pathlib import Path

# Base URL to search for
BASE_URL = 'https://d1q2obbsk20i9j.cloudfront.net/live/s3fs-public/'
LOCAL_ASSETS_DIR = 'local_assets'
REFERER = 'https://www.novaivffertility.com/'

def download_file(url, local_path):
    if os.path.exists(local_path):
        return True
    
    print(f"Downloading {url} to {local_path}...")
    os.makedirs(os.path.dirname(local_path), exist_ok=True)
    
    req = urllib.request.Request(url, headers={'Referer': REFERER})
    try:
        with urllib.request.urlopen(req) as response, open(local_path, 'wb') as out_file:
            out_file.write(response.read())
        return True
    except urllib.error.URLError as e:
        print(f"Failed to download {url}: {e}")
        return False

def process_html_file(filepath, base_dir):
    with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()

    # Find all occurrences of the base URL
    urls = re.findall(r'(https://d1q2obbsk20i9j\.cloudfront\.net/live/s3fs-public/[^"\'>\s]+)', content)
    
    if not urls:
        return

    # Deduplicate
    urls = list(set(urls))
    
    modifications = 0
    for url in urls:
        # Extract the path after the base url
        relative_asset_path = url[len(BASE_URL):]
        # Some URLs might have query params like ?v=123, we can remove them for the local filename
        clean_relative_asset_path = relative_asset_path.split('?')[0]
        
        # Absolute local path to save the asset
        local_save_path = os.path.join(base_dir, LOCAL_ASSETS_DIR, clean_relative_asset_path)
        
        # Download
        if download_file(url, local_save_path):
            # Calculate the relative path from the HTML file to the local asset
            html_dir = os.path.dirname(filepath)
            asset_absolute_path = os.path.abspath(local_save_path)
            html_absolute_dir = os.path.abspath(html_dir)
            
            # Get relative path for HTML src/href attribute
            # use posixpath to get forward slashes
            rel_path = os.path.relpath(asset_absolute_path, html_absolute_dir).replace('\\', '/')
            
            # Replace in content
            content = content.replace(url, rel_path)
            modifications += 1

    if modifications > 0:
        print(f"Updated {modifications} links in {filepath}")
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(content)

def main():
    base_dir = os.getcwd()
    print(f"Starting asset fix in {base_dir}...")
    
    html_files = list(Path(base_dir).rglob('*.html'))
    print(f"Found {len(html_files)} HTML files.")
    
    for html_file in html_files:
        process_html_file(str(html_file), base_dir)
        
    print("Done!")

if __name__ == '__main__':
    main()
