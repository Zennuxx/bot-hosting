export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method === 'POST') {
        try {
            const { fileName, fileContent } = req.body;
            
            if (!process.env.RENDER_API_KEY) {
                throw new Error('Render API key not configured');
            }
            
            // Auto-fetch owner ID
            const ownersResponse = await fetch('https://api.render.com/v1/owners', {
                headers: {
                    'Authorization': `Bearer ${process.env.RENDER_API_KEY}`,
                },
            });
            
            const owners = await ownersResponse.json();
            if (!owners || owners.length === 0) {
                throw new Error('No Render account found');
            }
            
            const ownerId = owners[0].id;
            console.log('Using owner ID:', ownerId);
            
            const decodedContent = Buffer.from(fileContent, 'base64').toString('utf-8');
            const dependencies = detectDependencies(decodedContent);
            const requirementsTxt = generateRequirements(dependencies);
            
            const serviceName = `bot-${Date.now()}`;
            
            const serviceData = {
                type: 'web_service',
                name: serviceName,
                ownerId: ownerId,
                env: 'python',
                region: 'oregon',
                plan: 'starter',
                buildCommand: 'pip install -r requirements.txt',
                startCommand: `python ${fileName}`,
                autoDeploy: 'no',
            };
            
            const renderResponse = await fetch('https://api.render.com/v1/services', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.RENDER_API_KEY}`,
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(serviceData),
            });
            
            const responseText = await renderResponse.text();
            console.log('Render response:', responseText);
            
            if (!renderResponse.ok) {
                throw new Error(responseText);
            }
            
            const service = JSON.parse(responseText);
            
            return res.status(200).json({
                success: true,
                serviceId: service.id,
                message: 'Bot deployed successfully!',
            });
            
        } catch (error) {
            console.error('Deploy error:', error);
            return res.status(500).json({
                success: false,
                message: error.message || 'Deployment failed',
            });
        }
    }

    if (req.method === 'DELETE') {
        try {
            const { serviceId } = req.query;
            
            await fetch(`https://api.render.com/v1/services/${serviceId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${process.env.RENDER_API_KEY}`,
                },
            });
            
            return res.status(200).json({
                success: true,
                message: 'Bot stopped successfully',
            });
            
        } catch (error) {
            return res.status(500).json({
                success: false,
                message: 'Failed to stop bot',
            });
        }
    }

    return res.status(405).json({ message: 'Method not allowed' });
}

function detectDependencies(fileContent) {
    const deps = [];
    if (fileContent.includes('telegram')) deps.push('python-telegram-bot==20.7');
    if (fileContent.includes('discord')) deps.push('discord.py==2.3.2');
    if (fileContent.includes('flask')) deps.push('flask==3.0.0');
    if (fileContent.includes('requests')) deps.push('requests==2.31.0');
    return deps;
}

function generateRequirements(dependencies) {
    if (dependencies.length === 0) return '';
    return dependencies.join('\n') + '\n';
    }
