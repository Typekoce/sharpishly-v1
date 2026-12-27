Install:  bash install.sh /path/to/sharpishly

Add to env.php:
  define('KAFKA_MODULE_ENABLED', '1');
  define('KAFKA_ADMIN_USER_IDS', '1');   // your user.id from /php/auth/status
  define('KAFKA_HOME', '/opt/kafka');    // folder containing bin/kafka-topics.sh
  define('KAFKA_BOOTSTRAP_SERVERS', 'localhost:9092');
  // define('JAVA_HOME', '/usr/lib/jvm/...');  only if java is not on PATH

PHP's user (www-data) needs Java and permission to run the Kafka scripts.
