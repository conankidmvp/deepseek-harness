location = /admin/dsh { return 308 /admin/dsh/; }
location ^~ /admin/dsh/ {
    auth_request /_alfred_session;
    proxy_pass http://127.0.0.1:28831;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $dsh_connection;
    proxy_set_header Authorization "";
    proxy_buffering off;
    proxy_read_timeout 3600s;
    proxy_hide_header Set-Cookie;
    access_log off;
}
