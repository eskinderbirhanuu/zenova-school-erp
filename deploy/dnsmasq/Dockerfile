FROM alpine:3.20
RUN apk add --no-cache dnsmasq
EXPOSE 53/udp 53/tcp
CMD ["dnsmasq", "-k", "--conf-file=/etc/dnsmasq.conf", "--log-facility=-"]
